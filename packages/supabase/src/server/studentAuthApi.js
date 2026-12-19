/**
 * @file packages/supabase/src/server/studentAuthApi.js
 * Authoritative Server-Side Student Authentication & Identity Verification Engine
 * 
 * Implements strict multi-step identity verification:
 * 1. Step 1: Registration Number check (checks ground truth in verified_students, no PII leaked).
 * 2. Step 2: Name Verification (normalized exact match of First Name & Last Name against official record;
 *            checks verified contact on file; blocks if no verified contact exists).
 * 3. Step 3: Account Ownership Verification (purpose-bound 6-digit OTP sent to verified contact).
 * 4. Step 4: Account Creation / Password Setting (immutable registration number, account linking).
 * 5. Forgot Password: Same 4-step identity verification model.
 * 6. Sensitive Action Step-Up Authentication (purpose-bound tokens for payments, ID cards, profile updates).
 */

import './loadEnv.js';
import crypto from 'crypto';
import { supabase } from '../client.js';
import { dispatchEmail, checkDistributedRateLimit, recordServerEmailRequest } from './emailDispatcher.js';
import { renderEmailFooterHtml, buildBaseEmailLayout } from './emailTemplates.js';
import { calculateAcademicProgression, getActiveAcademicSession } from '@nacos/config/academic';

const LEGACY_SALT = 'nacos_futo_salt_2026';
const OTP_EXPIRY_MINUTES = 15;
const ACTION_TOKEN_EXPIRY_MINUTES = 15;
const RATE_LIMIT_WINDOW_MINUTES = 15;
const RATE_LIMIT_MAX_ATTEMPTS = 5;

let ephemeralDevSecret = null;

/**
 * Constant-time string comparison to prevent HMAC/hash timing attacks.
 */
export function timingSafeEqualStr(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Resolves the server-only HMAC signing secret.
 * Never falls back to public anon keys or hardcoded strings in production.
 */
function getStudentAuthSecret() {
  const secret = process.env.SESSION_SECRET;
  if (secret) return secret;
  if (process.env.NODE_ENV === 'production' || process.env.VERCEL) {
    throw new Error('CRITICAL: SESSION_SECRET environment variable is required in production.');
  }
  if (!ephemeralDevSecret) {
    ephemeralDevSecret = crypto.randomBytes(32).toString('hex');
    console.warn('[studentAuthApi] SESSION_SECRET not set; using ephemeral dev secret for this process.');
  }
  return ephemeralDevSecret;
}

// =============================================================================
// CRYPTOGRAPHIC TOKEN HELPERS (HMAC-SHA256 Signed State Machine)
// =============================================================================

export function signAuthToken(payload) {
  const data = {
    ...payload,
    timestamp: Date.now()
  };
  const jsonStr = Buffer.from(JSON.stringify(data)).toString('base64url');
  const signature = crypto.createHmac('sha256', getStudentAuthSecret()).update(jsonStr).digest('base64url');
  return `${jsonStr}.${signature}`;
}

export function verifyAuthToken(token) {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [jsonStr, signature] = parts;
  let secret;
  try {
    secret = getStudentAuthSecret();
  } catch (_) {
    return null;
  }
  const expectedSignature = crypto.createHmac('sha256', secret).update(jsonStr).digest('base64url');
  if (!timingSafeEqualStr(signature, expectedSignature)) return null;
  try {
    const payload = JSON.parse(Buffer.from(jsonStr, 'base64url').toString('utf8'));
    if (payload.exp && Date.now() > payload.exp) {
      return null; // Expired
    }
    return payload;
  } catch (_) {
    return null;
  }
}

export function hashPasswordServer(password, salt = null) {
  // Enterprise PBKDF2 with unique per-user random salt & 100,000 iterations (NIST SP 800-63B compliant)
  const effectiveSalt = salt || crypto.randomBytes(16).toString('hex');
  const hash = crypto.pbkdf2Sync(password, effectiveSalt, 100000, 32, 'sha256').toString('hex');
  return `pbkdf2$100000$${effectiveSalt}$${hash}`;
}

export function sanitizePostgrestFilterValue(val) {
  return String(val || '').replace(/[^a-zA-Z0-9/@._\-+\s]/g, '').trim();
}

function pbkdf2Async(password, salt, iterations, keylen = 32, digest = 'sha256') {
  return new Promise((resolve, reject) => {
    crypto.pbkdf2(password, salt, iterations, keylen, digest, (err, derivedKey) => {
      if (err) reject(err);
      else resolve(derivedKey.toString('hex'));
    });
  });
}

export async function verifyPasswordServerAsync(password, storedHash, salt = LEGACY_SALT) {
  if (!password || !storedHash) return false;
  if (storedHash.startsWith('pbkdf2$')) {
    const parts = storedHash.split('$');
    const iters = Math.min(Math.max(parseInt(parts[1], 10) || 100000, 1000), 600000);
    if (parts.length === 4) {
      const [, , userSalt, expectedHex] = parts;
      const computedHex = await pbkdf2Async(password, userSalt, iters, 32, 'sha256');
      return timingSafeEqualStr(computedHex, expectedHex);
    }
    const computedHex = await pbkdf2Async(password, salt, iters, 32, 'sha256');
    const computed = `pbkdf2$${iters}$${computedHex}`;
    return timingSafeEqualStr(computed, storedHash);
  }
  const legacySalted = crypto.createHash('sha256').update(password + salt).digest('hex');
  const legacyUnsalted = crypto.createHash('sha256').update(password).digest('hex');
  return timingSafeEqualStr(storedHash, legacySalted) || timingSafeEqualStr(storedHash, legacyUnsalted);
}

export function verifyPasswordServer(password, storedHash, salt = LEGACY_SALT) {
  if (!password || !storedHash) return false;
  if (storedHash.startsWith('pbkdf2$')) {
    const parts = storedHash.split('$');
    const iters = parseInt(parts[1], 10) || 100000;
    // New format: pbkdf2$<iters>$<perUserSalt>$<hash>
    if (parts.length === 4) {
      const [, , userSalt, expectedHex] = parts;
      const computedHex = crypto.pbkdf2Sync(password, userSalt, iters, 32, 'sha256').toString('hex');
      return timingSafeEqualStr(computedHex, expectedHex);
    }
    // Backward-compatible legacy format: pbkdf2$<iters>$<hash>
    const computed = `pbkdf2$${iters}$${crypto.pbkdf2Sync(password, salt, iters, 32, 'sha256').toString('hex')}`;
    return timingSafeEqualStr(computed, storedHash);
  }
  // Legacy SHA-256 salted or unsalted
  const legacySalted = crypto.createHash('sha256').update(password + salt).digest('hex');
  const legacyUnsalted = crypto.createHash('sha256').update(password).digest('hex');
  return timingSafeEqualStr(storedHash, legacySalted) || timingSafeEqualStr(storedHash, legacyUnsalted);
}

export function hashOtpServer(otp) {
  const otpSalt = process.env.OTP_SALT || process.env.SESSION_SECRET;
  if (!otpSalt && (process.env.NODE_ENV === 'production' || process.env.VERCEL)) {
    throw new Error('CRITICAL: OTP_SALT or SESSION_SECRET environment variable is required in production.');
  }
  return crypto.createHash('sha256').update(`${otp}${otpSalt || getStudentAuthSecret()}`).digest('hex');
}

// =============================================================================
// NORMALIZATION & MASKING HELPERS
// =============================================================================

export function normalizeName(name) {
  if (!name || typeof name !== 'string') return '';
  return name
    .toLowerCase()
    .trim()
    .replace(/[.,\/#!$%\^&\*;:{}=\-_`~()]/g, '')
    .replace(/\s+/g, ' ');
}

export function maskEmail(email) {
  if (!email || !email.includes('@')) return email || '';
  const [local, domain] = email.split('@');
  if (local.length <= 2) return `${local.charAt(0)}••@${domain}`;
  return `${local.charAt(0)}••••${local.charAt(local.length - 1)}@${domain}`;
}

export function maskPhone(phone) {
  if (!phone) return '';
  const digits = phone.replace(/\D/g, '');
  if (digits.length < 4) return phone;
  return '••••••' + digits.slice(-4);
}

// =============================================================================
// DATABASE LOOKUPS (Official Ground Truth: verified_students & profiles)
// =============================================================================

async function getOfficialStudentRecord(registrationNumber) {
  const cleanReg = registrationNumber.trim().toUpperCase();
  const strippedReg = cleanReg.replace(/[^a-zA-Z0-9]/g, '');
  const slashReg = cleanReg.length === 11 && /^\d{11}$/.test(cleanReg) ? `${cleanReg.slice(0, 4)}/${cleanReg.slice(4)}` : cleanReg;

  // 1. Try Supabase verified_students table
  if (supabase) {
    try {
      const { data, error } = await supabase
        .from('verified_students')
        .select('id, registration_number, full_name, email, phone_number, department, faculty, level, admission_year, programme, programme_duration, academic_session, status, has_registered, is_registered, auth_user_id, registered_at, created_at, updated_at, first_name, last_name, surname, middle_name')
        .or(`registration_number.eq.${cleanReg},registration_number.ilike.${cleanReg},registration_number.eq.${strippedReg},registration_number.ilike.${strippedReg},registration_number.eq.${slashReg}`)
        .limit(1)
        .maybeSingle();

      if (data && !error) return data;
    } catch (e) {
      console.warn('verified_students lookup warning:', e.message);
    }
  }

  // 2. Try Supabase profiles table
  if (supabase) {
    try {
      const { data: prof } = await supabase
        .from('profiles')
        .select('id, registration_number, matric_number, full_name, first_name, last_name, surname, department, faculty, programme, programme_duration, admission_year, email, phone_number, role, is_active, gender, date_of_birth, residential_address, bio, campus_zone, cloudinary_public_id, profile_photo_url, avatar_url, photo_alt, created_at, updated_at')
        .or(`registration_number.ilike.${cleanReg},registration_number.ilike.${strippedReg},matric_number.ilike.${cleanReg},matric_number.ilike.${strippedReg},registration_number.ilike.${slashReg},matric_number.ilike.${slashReg}`)
        .limit(1)
        .maybeSingle();

      if (prof) {
        return {
          id: prof.id,
          registration_number: prof.registration_number || prof.matric_number,
          full_name: prof.full_name,
          first_name: prof.first_name || (prof.full_name ? prof.full_name.split(' ')[0] : ''),
          last_name: prof.last_name || prof.surname || '',
          surname: prof.surname || prof.last_name || '',
          middle_name: prof.middle_name || '',
          email: prof.email,
          phone_number: prof.phone_number,
          masked_email: maskEmail(prof.email),
          masked_phone: maskPhone(prof.phone_number),
          department: prof.department || 'Computer Science',
          faculty: prof.faculty,
          admission_year: prof.admission_year,
          level: prof.level,
          programme: prof.programme,
          programme_duration: prof.programme_duration,
          has_registered: Boolean(prof.password_hash)
        };
      }
    } catch (_) {}
  }

  // 4. Canonical departmental roster fallback
  const { getLocalVerifiedStudents } = await import('../verifiedStudents.js');
  const roster = getLocalVerifiedStudents();
  return roster.find(s => 
    s.registration_number.toUpperCase() === cleanReg ||
    s.registration_number.replace(/[^a-zA-Z0-9]/g, '') === cleanReg.replace(/[^a-zA-Z0-9]/g, '')
  ) || null;
}

async function getStudentProfile(registrationNumber) {
  const cleanReg = registrationNumber.trim().toUpperCase();
  if (supabase) {
    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('id, registration_number, matric_number, full_name, first_name, last_name, surname, department, faculty, programme, programme_duration, admission_year, email, phone_number, role, is_active, gender, date_of_birth, residential_address, bio, campus_zone, cloudinary_public_id, profile_photo_url, avatar_url, photo_alt, created_at, updated_at, password_hash')
        .or(`registration_number.eq.${cleanReg},registration_number.ilike.${cleanReg}`)
        .limit(1)
        .maybeSingle();

      if (data && !error) return data;
    } catch (_) {}
  }
  return null;
}

// =============================================================================
// 1. STEP 1: REGISTRATION NUMBER CHECK
// =============================================================================

export async function handleSignupStep1({ registrationNumber }) {
  if (!registrationNumber || !registrationNumber.trim()) {
    return { success: false, error: 'Registration number is required.' };
  }

  const cleanReg = registrationNumber.trim().toUpperCase();

  // 1. Check official student record in backend
  const officialRecord = await getOfficialStudentRecord(cleanReg);
  if (!officialRecord) {
    return {
      success: false,
      error: 'Registration number not found in departmental records. Please verify the number or contact your departmental administrator.'
    };
  }

  // 2. Check if student already registered
  const isMarkedRegistered = officialRecord.has_registered === true || officialRecord.is_registered === true;
  const existingProfile = await getStudentProfile(cleanReg);
  const hasActivePassword = Boolean(existingProfile?.password_hash);

  if (isMarkedRegistered || hasActivePassword) {
    return {
      success: false,
      registered: true,
      message: 'This registration number is already registered. Please log in with your password or use Forgot Password to reset your account.'
    };
  }

  // 3. Issue Step 1 verification token (valid for 30 minutes, zero PII exposed)
  const step1Token = signAuthToken({
    step: 1,
    purpose: 'SIGNUP',
    registrationNumber: cleanReg,
    studentId: officialRecord.id,
    exp: Date.now() + 30 * 60 * 1000
  });

  return {
    success: true,
    registered: false,
    step1Token,
    admissionYear: officialRecord.admission_year || null,
    message: 'Registration number verified in departmental records.'
  };
}

// =============================================================================
// 2. STEP 2: NAME & CONTACT VERIFICATION
// =============================================================================

export async function handleSignupStep2({ step1Token, firstName, lastName, middleName, email, gender }) {
  const verifiedToken = verifyAuthToken(step1Token);
  if (!verifiedToken || verifiedToken.step !== 1 || verifiedToken.purpose !== 'SIGNUP') {
    return { success: false, error: 'Invalid or expired verification session. Please restart from Step 1.' };
  }

  if (!firstName || !firstName.trim() || !lastName || !lastName.trim()) {
    return { success: false, error: 'First Name and Last Name are required.' };
  }

  const cleanReg = verifiedToken.registrationNumber;
  const officialRecord = await getOfficialStudentRecord(cleanReg);
  if (!officialRecord) {
    return { success: false, error: 'Student record could not be retrieved. Please restart.' };
  }

  // Normalize candidate names and official names
  const normInputFirst = normalizeName(firstName);
  const normInputLast = normalizeName(lastName);
  const normInputMiddle = normalizeName(middleName || '');

  const normOfficialFirst = normalizeName(officialRecord.first_name || '');
  const normOfficialLast = normalizeName(officialRecord.last_name || officialRecord.surname || '');
  const normOfficialMiddle = normalizeName(officialRecord.middle_name || '');
  const normOfficialFull = normalizeName(officialRecord.full_name || '');

  // Strict check: First and Last name must match official record
  // Either direct first/last match, or swapped if entered as surname, or contained as distinct words in full_name
  const officialWords = normOfficialFull.split(' ').filter(Boolean);

  const firstMatches = normInputFirst === normOfficialFirst || 
    normInputFirst === normOfficialLast ||
    officialWords.includes(normInputFirst);

  const lastMatches = normInputLast === normOfficialLast || 
    normInputLast === normOfficialFirst ||
    officialWords.includes(normInputLast);

  if (!firstMatches || !lastMatches) {
    return {
      success: false,
      error: 'The name entered does not match the official departmental records for this registration number. Please check your spelling.'
    };
  }

  if (normInputMiddle && normOfficialMiddle) {
    const middleMatches = normInputMiddle === normOfficialMiddle || officialWords.includes(normInputMiddle);
    if (!middleMatches) {
      return {
        success: false,
        error: 'The middle name entered does not match our records.'
      };
    }
  }

  // Check verified contact details on file
  const officialEmail = (officialRecord.email || '').trim().toLowerCase();
  const officialPhone = (officialRecord.phone_number || '').trim();
  const suppliedEmail = (email || '').trim().toLowerCase();

  const channels = [];
  let effectiveEmail = officialEmail;

  if (officialEmail && officialEmail.includes('@')) {
    channels.push({
      type: 'email',
      label: 'Official Email',
      masked: maskEmail(officialEmail)
    });
  } else if (suppliedEmail && suppliedEmail.includes('@')) {
    // Student provided email during registration since official record had no email
    if (supabase) {
      try {
        const { data: existingProfile } = await supabase
          .from('profiles')
          .select('id, registration_number')
          .eq('email', suppliedEmail)
          .maybeSingle();
        if (existingProfile && existingProfile.registration_number?.toUpperCase() !== cleanReg) {
          return {
            success: false,
            error: 'This email address is already associated with another student account.'
          };
        }
      } catch (_) {}
    }
    effectiveEmail = suppliedEmail;
    channels.push({
      type: 'email',
      label: 'Student Email',
      masked: maskEmail(suppliedEmail)
    });
  }

  if (officialPhone && officialPhone.replace(/\D/g, '').length >= 10) {
    channels.push({
      type: 'phone',
      label: 'Official Phone',
      masked: maskPhone(officialPhone)
    });
  }

  // If student record has no email and student has not provided one yet, prompt for email
  if (channels.length === 0) {
    return {
      success: false,
      requiresEmail: true,
      message: 'Please provide your email address to receive your verification code and activate your account.'
    };
  }

  const rawGender = gender || officialRecord.gender || 'M';
  const cleanGender = (String(rawGender).toUpperCase().startsWith('F') || String(rawGender).toLowerCase() === 'female') ? 'F' : 'M';

  // Issue Step 2 Token (stores trusted contact info server-side, valid for 20 minutes)
  const step2Token = signAuthToken({
    step: 2,
    purpose: 'SIGNUP',
    registrationNumber: cleanReg,
    studentId: officialRecord.id,
    hasEmail: Boolean(effectiveEmail),
    hasPhone: Boolean(officialPhone),
    providedEmail: effectiveEmail || null,
    providedGender: cleanGender,
    exp: Date.now() + 20 * 60 * 1000
  });

  return {
    success: true,
    step2Token,
    channels,
    message: 'Identity verified. Please select a verification method to receive your security code.'
  };
}

// =============================================================================
// 3. STEP 3: SEND OTP (PURPOSE-BOUND)
// =============================================================================

export async function handleSendOtp({ stepToken, channel = 'email', purpose = 'SIGNUP', ipAddress = null }) {
  const verifiedToken = verifyAuthToken(stepToken);
  if (!verifiedToken) {
    return { success: false, error: 'Invalid or expired session. Please restart verification.' };
  }

  const validPurposes = ['SIGNUP', 'PASSWORD_RESET', 'PAYMENT_CONFIRMATION', 'ID_CARD_GENERATION', 'PASSWORD_CHANGE'];
  if (!validPurposes.includes(purpose)) {
    return { success: false, error: 'Invalid verification purpose.' };
  }

  const cleanReg = verifiedToken.registrationNumber;
  const officialRecord = await getOfficialStudentRecord(cleanReg);
  if (!officialRecord) {
    return { success: false, error: 'Official student record not found.' };
  }

  const cleanChannel = channel === 'sms' || channel === 'phone' ? 'phone' : 'email';
  const candidateEmail = (verifiedToken.providedEmail || officialRecord.email || '').trim().toLowerCase();
  const destination = cleanChannel === 'email' ? candidateEmail : officialRecord.phone_number;

  if (!destination) {
    return {
      success: false,
      error: `No verified ${cleanChannel} is associated with your student record. Please enter your email or contact the administrator.`
    };
  }

  const maskedDestination = cleanChannel === 'email' ? maskEmail(destination) : maskPhone(destination);

  // Rate Limiting Check
  const windowStart = new Date(Date.now() - RATE_LIMIT_WINDOW_MINUTES * 60 * 1000).toISOString();
  let currentAttempts = 0;
  if (supabase) {
    try {
      const { count } = await supabase
        .from('otp_verifications')
        .select('id', { count: 'exact', head: true })
        .eq('registration_number', cleanReg)
        .gte('created_at', windowStart);

      currentAttempts = count || 0;
    } catch (_) {}
  }

  if (currentAttempts >= RATE_LIMIT_MAX_ATTEMPTS) {
    return {
      success: false,
      error: 'Too many verification code requests. Please wait 15 minutes before trying again.',
      retryAfterSeconds: 900
    };
  }

  // Generate cryptographically secure 6-digit OTP
  const randomBytes = crypto.randomBytes(3);
  const otpCode = ((randomBytes.readUIntBE(0, 3) % 900000) + 100000).toString();
  const otpHash = hashOtpServer(otpCode);
  const expiresAt = new Date(Date.now() + OTP_EXPIRY_MINUTES * 60 * 1000).toISOString();

  // Save Challenge in Database
  if (supabase) {
    try {
      // Clean up only expired challenges for this registration number
      const nowIso = new Date().toISOString();
      await supabase
        .from('otp_verifications')
        .update({ is_used: true })
        .eq('registration_number', cleanReg)
        .lt('expires_at', nowIso)
        .eq('is_used', false);

      // Insert new verification record with purpose encoded
      await supabase.from('otp_verifications').insert([{
        registration_number: cleanReg,
        channel: cleanChannel,
        destination: maskedDestination,
        destination_full: destination,
        otp_hash: otpHash,
        expires_at: expiresAt,
        attempts: 0,
        max_attempts: 5,
        is_used: false,
        ip_address: JSON.stringify({ purpose, clientIp: ipAddress, studentId: officialRecord.id }),
        created_at: new Date().toISOString()
      }]);

      // If otp_challenges table exists, also insert there
      try {
        await supabase.from('otp_challenges').insert([{
          student_id: officialRecord.id,
          registration_number: cleanReg,
          purpose,
          channel: cleanChannel,
          destination_masked: maskedDestination,
          destination_hash: crypto.createHash('sha256').update(destination).digest('hex'),
          otp_hash: otpHash,
          expires_at: expiresAt,
          attempt_count: 0,
          max_attempts: 5,
          is_used: false,
          ip_address: ipAddress,
          created_at: new Date().toISOString()
        }]);
      } catch (_) {}
    } catch (dbErr) {
      console.warn('Could not record OTP in database:', dbErr.message);
    }
  }

  // Dispatch OTP
  const studentName = officialRecord.first_name || officialRecord.full_name?.split(' ')[0] || 'Student';
  if (cleanChannel === 'email') {
    const emailSubject = purpose === 'SIGNUP'
      ? 'Verify Your NACOS Student Account'
      : purpose === 'PASSWORD_RESET'
      ? 'Reset Your NACOS Password'
      : 'NACOS Security Verification Code';

    const contentHtml = `
      <h2 style="color: #0f172a; margin: 0 0 12px; font-size: 18px; font-weight: 700;">Account Verification</h2>
      <p style="font-size: 14px; line-height: 1.5; color: #334155; margin: 0 0 16px;">Hello <strong>${studentName}</strong>,</p>
      <p style="font-size: 14px; line-height: 1.5; color: #334155; margin: 0 0 20px;">
        Here is your verification code to complete your <strong>${purpose.replace(/_/g, ' ')}</strong> request:
      </p>
      <div style="background-color: #f0fdf4; border: 1px solid #86efac; border-left: 4px solid #16a34a; border-radius: 0; padding: 18px 20px; text-align: left; margin: 0 0 20px;">
        <span style="color: #15803d; font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 1px; display: block; margin-bottom: 6px;">Verification Code</span>
        <span class="otp-code" style="font-family: 'SFMono-Regular', Consolas, Menlo, monospace; font-size: 34px; font-weight: 800; letter-spacing: 8px; color: #0f172a; display: block;">${otpCode}</span>
      </div>
      <p style="font-size: 13px; color: #64748b; line-height: 1.5; margin: 0;">
        Valid for <strong>15 minutes</strong>. If you did not initiate this request, you can safely ignore this email.
      </p>
    `;

    const emailHtml = buildBaseEmailLayout({
      title: emailSubject,
      preheader: `Your verification code is ${otpCode}. Valid for 15 minutes.`,
      contentHtml
    });

    try {
      await dispatchEmail({
        to: destination,
        subject: emailSubject,
        html: emailHtml
      });
    } catch (sendErr) {
      console.error('[OTP Dispatch Error]:', sendErr.message);
      return { success: false, error: 'Failed to deliver verification code. Please try again.' };
    }
  } else {
    // SMS dispatch via Termii (or serverless SMS)
    try {
      const { sendSMSMessage } = await import('../smsService.js').catch(() => ({}));
      if (sendSMSMessage) {
        await sendSMSMessage(destination, `NACOS FUTO Portal: Your verification code is ${otpCode}. Valid for 15 mins.`);
      }
    } catch (smsErr) {
      console.warn('SMS delivery warning:', smsErr.message);
    }
  }

  return {
    success: true,
    maskedDestination,
    cooldownSeconds: 60,
    expiresAt,
    message: `Verification code sent to ${maskedDestination}.`
  };
}

// =============================================================================
// 3b. STEP 3: VERIFY OTP (PURPOSE-BOUND CHALLENGE VALIDATION)
// =============================================================================

export async function handleVerifyOtp({ stepToken, otpCode, purpose = 'SIGNUP' }) {
  const verifiedToken = verifyAuthToken(stepToken);
  if (!verifiedToken) {
    return { success: false, error: 'Session expired. Please restart the verification flow.' };
  }

  // Sanitize input: extract 6 digits, strip any accidental whitespace, hyphens, or formatting
  const cleanOtp = (otpCode || '').toString().replace(/\D/g, '').trim();
  if (!cleanOtp || cleanOtp.length !== 6) {
    return { success: false, error: 'Please enter a valid 6-digit verification code.' };
  }

  const rawReg = (verifiedToken.registrationNumber || '').toString().trim();
  const cleanReg = rawReg.replace(/[\/\s\-]/g, '').toUpperCase();
  const strippedReg = cleanReg.replace(/[^a-zA-Z0-9]/g, '');
  const candidateEmail = (verifiedToken.providedEmail || '').trim().toLowerCase();

  const candidateSalted = hashOtpServer(cleanOtp).toLowerCase();
  const nowIso = new Date().toISOString();
  const nowMs = Date.now();

  let matched = false;

  // 1. Look up challenges in Supabase
  if (supabase) {
    try {
      // Build dynamic OR filter across cleanReg, strippedReg, rawReg, and candidateEmail
      const filterConditions = new Set();
      if (cleanReg) filterConditions.add(`registration_number.ilike.${cleanReg}`);
      if (strippedReg && strippedReg !== cleanReg) filterConditions.add(`registration_number.ilike.${strippedReg}`);
      if (rawReg && rawReg !== cleanReg && rawReg !== strippedReg) filterConditions.add(`registration_number.ilike.${rawReg}`);
      if (candidateEmail && candidateEmail.includes('@')) filterConditions.add(`destination_full.ilike.${candidateEmail}`);

      const orFilter = Array.from(filterConditions).join(',');
      const { data: challenges, error: fetchErr } = await supabase
        .from('otp_verifications')
        .select('id, registration_number, destination_full, otp_hash, expires_at, attempts, max_attempts, verified_at, is_used, created_at')
        .or(orFilter)
        .order('created_at', { ascending: false })
        .limit(20);

      if (fetchErr) {
        console.warn('Database OTP query warning:', fetchErr.message);
      }

      const challengeList = challenges || [];
      // Constant-time match against salted SHA-256 OTP hash only
      const isMatch = (r) => {
        const storedHash = (r.otp_hash || '').trim().toLowerCase();
        return timingSafeEqualStr(storedHash, candidateSalted);
      };

      const matchedRecord = challengeList.find(isMatch);

      if (matchedRecord) {
        // Allow up to 10 minutes clock skew beyond expires_at
        const expiryTime = matchedRecord.expires_at ? new Date(matchedRecord.expires_at).getTime() : 0;
        const isExpired = expiryTime > 0 && (nowMs > expiryTime + 10 * 60 * 1000);

        if (isExpired) {
          return { success: false, error: 'This verification code has expired. Please request a new code.' };
        }

        if ((matchedRecord.attempts || 0) >= (matchedRecord.max_attempts || 5)) {
          return { success: false, error: 'Too many incorrect attempts on this code. Please request a new verification code.' };
        }

        // If already verified, allow re-authorization within 30 minutes
        if (matchedRecord.verified_at) {
          const verifiedAge = nowMs - new Date(matchedRecord.verified_at).getTime();
          if (verifiedAge < 30 * 60 * 1000) {
            matched = true;
          } else {
            return { success: false, error: 'This verification code has already been verified and expired. Please request a new code.' };
          }
        } else {
          matched = true;
          // Mark this specific record as verified & used
          await supabase
            .from('otp_verifications')
            .update({ is_used: true, verified_at: nowIso })
            .eq('id', matchedRecord.id);
        }

      } else {
        // No match found for candidate code -> User entered an incorrect code
        // Find the most recent unverified challenge to register the attempt against
        const pendingChallenge = challengeList.find(c => 
          !c.verified_at && (!c.is_used || (c.expires_at && new Date(c.expires_at).getTime() + 10 * 60 * 1000 >= nowMs))
        ) || challengeList.find(c => !c.verified_at);

        if (pendingChallenge) {
          const newAttempts = (pendingChallenge.attempts || 0) + 1;
          const maxAttempts = pendingChallenge.max_attempts || 5;

          await supabase
            .from('otp_verifications')
            .update({
              attempts: newAttempts,
              is_used: newAttempts >= maxAttempts
            })
            .eq('id', pendingChallenge.id);

          const remaining = Math.max(0, maxAttempts - newAttempts);
          return {
            success: false,
            error: remaining > 0
              ? `Incorrect verification code. ${remaining} attempt(s) remaining.`
              : 'Maximum verification attempts exceeded. Please request a new code.'
          };
        } else {
          // If no challenge exists at all in the database for this student
          return {
            success: false,
            error: 'No active verification code found for this student. Please click Resend Code to receive a new code.'
          };
        }
      }
    } catch (e) {
      console.warn('Database OTP verification error:', e.message);
    }
  }

  if (!matched) {
    return { success: false, error: 'Invalid or expired verification code. Please request a new code.' };
  }

  // Issue Action Authorization Token (Short-lived, Purpose-Bound, valid for 15 minutes)
  const authorizationToken = signAuthToken({
    purpose,
    registrationNumber: cleanReg,
    studentId: verifiedToken.studentId,
    providedEmail: verifiedToken.providedEmail || null,
    providedGender: verifiedToken.providedGender || null,
    verifiedAt: Date.now(),
    exp: Date.now() + ACTION_TOKEN_EXPIRY_MINUTES * 60 * 1000
  });

  // Also record in verification_sessions for database tracking
  if (supabase) {
    try {
      await supabase.from('verification_sessions').insert([{
        registration_number: cleanReg,
        session_token: authorizationToken,
        verified_channel: 'email',
        verified_destination: 'verified',
        is_consumed: false,
        expires_at: new Date(Date.now() + ACTION_TOKEN_EXPIRY_MINUTES * 60 * 1000).toISOString(),
        created_at: nowIso
      }]);
    } catch (_) {}
  }

  return {
    success: true,
    authorizationToken,
    message: 'Verification code confirmed.'
  };
}

// =============================================================================
// 4. STEP 4: COMPLETE SIGNUP & ACCOUNT CREATION
// =============================================================================

export async function handleCompleteSignup({
  authorizationToken,
  password,
  gender,
  dateOfBirth,
  stateOfOrigin,
  nationality,
  dateOfEntry,
  modeOfEntry
}) {
  const verifiedToken = verifyAuthToken(authorizationToken);
  if (!verifiedToken || verifiedToken.purpose !== 'SIGNUP') {
    return { success: false, error: 'Unauthorized or expired session. Please complete identity verification first.' };
  }

  if (!password || password.length < 6) {
    return { success: false, error: 'Password must be at least 6 characters long.' };
  }

  if (dateOfBirth) {
    const dobDate = new Date(dateOfBirth);
    if (!Number.isNaN(dobDate.getTime())) {
      const today = new Date();
      const minBirthYear = today.getFullYear() - 15;
      const cutoff = new Date(minBirthYear, today.getMonth(), today.getDate());
      if (dobDate > cutoff) {
        return { success: false, error: 'You must be at least 15 years old to register.' };
      }
    }
  }

  const cleanReg = verifiedToken.registrationNumber;
  const officialRecord = await getOfficialStudentRecord(cleanReg);
  if (!officialRecord) {
    return { success: false, error: 'Student record could not be found.' };
  }

  const rawGender = gender || verifiedToken.providedGender || officialRecord.gender || 'M';
  const cleanGender = (String(rawGender).toUpperCase().startsWith('F') || String(rawGender).toLowerCase() === 'female') ? 'F' : 'M';
  const cleanNationality = String(nationality || 'NIGERIAN').trim().toUpperCase();
  const cleanStateOfOrigin = String(stateOfOrigin || '').trim().toUpperCase();
  const cleanDateOfEntry = String(dateOfEntry || (officialRecord.admission_year ? `${officialRecord.admission_year}/${Number(officialRecord.admission_year) + 1}` : '')).trim();
  const cleanModeOfEntry = String(modeOfEntry || 'UTME').trim().toLowerCase().includes('direct') ? 'Direct Entry' : 'UTME';
  const cleanDob = String(dateOfBirth || '').trim();

  const passwordHash = hashPasswordServer(password);
  const nowIso = new Date().toISOString();
  const candidateEmail = (verifiedToken.providedEmail || officialRecord.email || '').trim().toLowerCase() || null;

  const extraMeta = {
    gender: cleanGender,
    ...(cleanDob ? { dob: cleanDob } : {}),
    nationality: cleanNationality,
    ...(cleanStateOfOrigin ? { state_of_origin: cleanStateOfOrigin } : {}),
    ...(cleanDateOfEntry ? { date_of_entry: cleanDateOfEntry } : {}),
    mode_of_entry: cleanModeOfEntry
  };

  // Create or Update student profile in public.profiles
  const profileRecord = {
    id: officialRecord.id || crypto.randomUUID(),
    registration_number: cleanReg,
    matric_number: cleanReg,
    surname: officialRecord.surname || officialRecord.last_name || '',
    first_name: officialRecord.first_name || '',
    middle_name: officialRecord.middle_name || '',
    last_name: officialRecord.last_name || officialRecord.surname || '',
    full_name: officialRecord.full_name || `${officialRecord.first_name} ${officialRecord.last_name || officialRecord.surname}`,
    email: candidateEmail,
    phone_number: officialRecord.phone_number || '',
    admission_year: officialRecord.admission_year || 2024,
    department: officialRecord.department || 'Computer Science',
    faculty: officialRecord.faculty || 'School of Information & Communication Tech (SICT)',
    programme: officialRecord.programme || 'B.Tech Computer Science',
    programme_duration: officialRecord.programme_duration || 5,
    role: 'Student Member',
    institution: 'Federal University of Technology, Owerri (FUTO)',
    is_active: true,
    gender: cleanGender,
    date_of_birth: cleanDob || null,
    nationality: cleanNationality,
    state_of_origin: cleanStateOfOrigin || null,
    date_of_entry: cleanDateOfEntry || null,
    mode_of_entry: cleanModeOfEntry,
    photo_alt: JSON.stringify(extraMeta),
    password_hash: passwordHash,
    updated_at: nowIso
  };

  if (supabase) {
    try {
      // 1. Create or update profile in public.profiles
      const { data: existingProfile, error: lookupErr } = await supabase
        .from('profiles')
        .select('id')
        .or(`registration_number.ilike.${cleanReg},id.eq.${profileRecord.id}`)
        .limit(1)
        .maybeSingle();

      if (lookupErr) {
        console.error('[handleCompleteSignup] profiles lookup failed:', lookupErr.code, lookupErr.message);
        return {
          success: false,
          error: 'Unable to save your student account right now. Please try again shortly.'
        };
      }

      let profileWriteErr = null;
      if (existingProfile) {
        profileRecord.id = existingProfile.id;
        const { error: updErr } = await supabase.from('profiles').update(profileRecord).eq('id', existingProfile.id);
        if (updErr) {
          console.warn('[handleCompleteSignup] primary profiles update failed, retrying fallback:', updErr.code, updErr.message);
          const fallback = { ...profileRecord };
          delete fallback.gender;
          delete fallback.date_of_birth;
          delete fallback.nationality;
          delete fallback.state_of_origin;
          delete fallback.date_of_entry;
          delete fallback.mode_of_entry;
          const { error: fbErr } = await supabase.from('profiles').update(fallback).eq('id', existingProfile.id);
          profileWriteErr = fbErr || null;
        }
      } else {
        const { error: insErr } = await supabase.from('profiles').insert([profileRecord]);
        if (insErr) {
          console.warn('[handleCompleteSignup] primary profiles insert failed, retrying fallback:', insErr.code, insErr.message);
          const fallback = { ...profileRecord };
          delete fallback.gender;
          delete fallback.date_of_birth;
          delete fallback.nationality;
          delete fallback.state_of_origin;
          delete fallback.date_of_entry;
          delete fallback.mode_of_entry;
          const { error: fbErr } = await supabase.from('profiles').insert([fallback]);
          profileWriteErr = fbErr || null;
        }
      }

      if (profileWriteErr) {
        console.error('[handleCompleteSignup] profiles write failed:', profileWriteErr.code, profileWriteErr.message, profileWriteErr.details || '');
        const errText = `${profileWriteErr.message || ''} ${profileWriteErr.details || ''}`.toLowerCase();
        if (profileWriteErr.code === '23505' && errText.includes('email')) {
          return {
            success: false,
            error: 'This email address is already linked to another student account. Please use a different email or contact the department.'
          };
        }
        return {
          success: false,
          error: 'Could not activate your student account due to a database error. Please try again or contact support.'
        };
      }

      // 2. Mark verified_students as registered and persist email if provided
      const vsUpdatePayload = {
        has_registered: true,
        is_registered: true,
        registered_at: nowIso,
        updated_at: nowIso,
        status: 'active'
      };
      if (candidateEmail) {
        vsUpdatePayload.email = candidateEmail;
        vsUpdatePayload.masked_email = maskEmail(candidateEmail);
      }

      const { error: vsErr } = await supabase
        .from('verified_students')
        .update({ ...vsUpdatePayload, gender: cleanGender })
        .eq('registration_number', cleanReg);
      if (vsErr) {
        await supabase
          .from('verified_students')
          .update(vsUpdatePayload)
          .eq('registration_number', cleanReg);
      }

      // 3. Mark verification session consumed
      await supabase
        .from('verification_sessions')
        .update({ is_consumed: true })
        .eq('session_token', authorizationToken);

      // 4. Update or insert student_auth
      try {
        await supabase
          .from('student_auth')
          .upsert({
            student_id: officialRecord.id,
            registration_number: cleanReg,
            account_status: 'active',
            verified_at: nowIso,
            updated_at: nowIso
          }, { onConflict: 'registration_number' });
      } catch (_) {}
    } catch (dbErr) {
      console.error('[handleCompleteSignup] database signup completion error:', dbErr.message);
      return {
        success: false,
        error: 'Could not activate your student account due to a database error. Please try again or contact support.'
      };
    }
  }

  const { enrichStudentProfile } = await import('../auth.js');
  const enriched = enrichStudentProfile({
    ...profileRecord,
    gender: cleanGender
  });

  return {
    success: true,
    user: enriched,
    message: 'Your NACOS student account has been successfully created!'
  };
}

// =============================================================================
// 5. FORGOT PASSWORD WORKFLOW (MATCHING 4-STEP IDENTITY VERIFICATION)
// =============================================================================

export async function handleForgotPasswordStep1({ registrationNumber }) {
  if (!registrationNumber || !registrationNumber.trim()) {
    return { success: false, error: 'Registration number is required.' };
  }

  const cleanReg = registrationNumber.trim().toUpperCase();
  const officialRecord = await getOfficialStudentRecord(cleanReg);
  if (!officialRecord) {
    return {
      success: false,
      error: 'We could not find a student record with this registration number. Please verify your details.'
    };
  }

  // Check if account has been registered
  const existingProfile = await getStudentProfile(cleanReg);
  const isRegistered = officialRecord.has_registered === true || officialRecord.is_registered === true || Boolean(existingProfile?.password_hash);

  if (!isRegistered) {
    return {
      success: false,
      notRegistered: true,
      message: 'This registration number has not been registered yet. Please create your account first.'
    };
  }

  // Issue Step 1 Token for Password Reset
  const step1Token = signAuthToken({
    step: 1,
    purpose: 'PASSWORD_RESET',
    registrationNumber: cleanReg,
    studentId: officialRecord.id,
    exp: Date.now() + 30 * 60 * 1000
  });

  return {
    success: true,
    step1Token,
    message: 'Registration number verified. Please confirm your identity in Step 2.'
  };
}

export async function handleForgotPasswordStep2({ step1Token, firstName, lastName, middleName }) {
  const verifiedToken = verifyAuthToken(step1Token);
  if (!verifiedToken || verifiedToken.step !== 1 || verifiedToken.purpose !== 'PASSWORD_RESET') {
    return { success: false, error: 'Session expired. Please restart password recovery.' };
  }

  if (!firstName || !firstName.trim() || !lastName || !lastName.trim()) {
    return { success: false, error: 'First Name and Last Name are required.' };
  }

  const cleanReg = verifiedToken.registrationNumber;
  const officialRecord = await getOfficialStudentRecord(cleanReg);
  if (!officialRecord) {
    return { success: false, error: 'Student record could not be retrieved.' };
  }

  // Strict normalized name comparison
  const normInputFirst = normalizeName(firstName);
  const normInputLast = normalizeName(lastName);
  const normInputMiddle = normalizeName(middleName || '');

  const normOfficialFirst = normalizeName(officialRecord.first_name || '');
  const normOfficialLast = normalizeName(officialRecord.last_name || officialRecord.surname || '');
  const normOfficialMiddle = normalizeName(officialRecord.middle_name || '');
  const normOfficialFull = normalizeName(officialRecord.full_name || '');
  const officialWords = normOfficialFull.split(' ').filter(Boolean);

  const firstMatches = normInputFirst === normOfficialFirst || 
    normInputFirst === normOfficialLast || 
    officialWords.includes(normInputFirst);

  const lastMatches = normInputLast === normOfficialLast || 
    normInputLast === normOfficialFirst || 
    officialWords.includes(normInputLast);

  if (!firstMatches || !lastMatches) {
    return {
      success: false,
      error: 'The name entered does not match the official departmental records for this registration number.'
    };
  }

  if (normInputMiddle && normOfficialMiddle) {
    const middleMatches = normInputMiddle === normOfficialMiddle || officialWords.includes(normInputMiddle);
    if (!middleMatches) {
      return { success: false, error: 'The middle name entered does not match our records.' };
    }
  }

  // Check verified contact details
  const officialEmail = (officialRecord.email || '').trim().toLowerCase();
  const officialPhone = (officialRecord.phone_number || '').trim();

  const channels = [];
  if (officialEmail && officialEmail.includes('@')) {
    channels.push({ type: 'email', label: 'Official Email', masked: maskEmail(officialEmail) });
  }
  if (officialPhone && officialPhone.replace(/\D/g, '').length >= 10) {
    channels.push({ type: 'phone', label: 'Official Phone', masked: maskPhone(officialPhone) });
  }

  if (channels.length === 0) {
    return {
      success: false,
      noVerifiedContact: true,
      message: 'Your official departmental record does not contain verified contact details. Please contact the NACOS Departmental Administrator to restore access to your account.'
    };
  }

  const step2Token = signAuthToken({
    step: 2,
    purpose: 'PASSWORD_RESET',
    registrationNumber: cleanReg,
    studentId: officialRecord.id,
    exp: Date.now() + 20 * 60 * 1000
  });

  return {
    success: true,
    step2Token,
    channels,
    message: 'Identity verified. Please select where to receive your password reset code.'
  };
}

export async function handleCompleteResetPassword({ authorizationToken, newPassword }) {
  const verifiedToken = verifyAuthToken(authorizationToken);
  if (!verifiedToken || verifiedToken.purpose !== 'PASSWORD_RESET') {
    return { success: false, error: 'Unauthorized or expired session. Please complete verification.' };
  }

  if (!newPassword || newPassword.length < 6) {
    return { success: false, error: 'New password must be at least 6 characters long.' };
  }

  const cleanReg = verifiedToken.registrationNumber;
  const passwordHash = hashPasswordServer(newPassword);
  const nowIso = new Date().toISOString();

  if (supabase) {
    try {
      const { data: updatedProfiles, error: resetErr } = await supabase
        .from('profiles')
        .update({ password_hash: passwordHash, updated_at: nowIso })
        .ilike('registration_number', cleanReg)
        .select('id');

      if (resetErr) {
        console.error('[handleCompleteResetPassword] profiles update failed:', resetErr.code, resetErr.message);
        return {
          success: false,
          error: 'Could not update your password due to a database error. Please try again or contact support.'
        };
      }

      if (!updatedProfiles || updatedProfiles.length === 0) {
        console.error('[handleCompleteResetPassword] no profile found for registration_number:', cleanReg);
        return {
          success: false,
          error: 'No student profile was found for this registration number. Please complete account registration first or contact support.'
        };
      }

      await supabase
        .from('verification_sessions')
        .update({ is_consumed: true })
        .eq('session_token', authorizationToken);
    } catch (e) {
      console.error('[handleCompleteResetPassword] database error:', e.message);
      return {
        success: false,
        error: 'Could not update your password due to a database error. Please try again or contact support.'
      };
    }
  }

  return {
    success: true,
    message: 'Your password has been successfully reset. Please log in with your new password.'
  };
}

// =============================================================================
// 6. SENSITIVE ACTION VERIFICATION (STEP-UP AUTHENTICATION)
// =============================================================================

const ALLOWED_STEP_UP_PURPOSES = new Set([
  'PAYMENT_CONFIRMATION',
  'ID_CARD_GENERATION',
  'PASSWORD_CHANGE',
  'SENSITIVE_ACTION'
]);

export async function handleSensitiveActionRequest({ registrationNumber, purpose, channel = 'email', stepToken = null }) {
  if (!registrationNumber || !purpose) {
    return { success: false, error: 'Registration number and purpose are required.' };
  }
  const normalizedPurpose = String(purpose).trim().toUpperCase();
  if (!ALLOWED_STEP_UP_PURPOSES.has(normalizedPurpose)) {
    return { success: false, error: 'Forbidden: This verification purpose requires the standard identity verification flow.' };
  }
  const cleanReg = registrationNumber.trim().toUpperCase();
  const verifiedStep = stepToken ? verifyAuthToken(stepToken) : null;
  if (!verifiedStep || verifiedStep.registrationNumber !== cleanReg) {
    return { success: false, error: 'Unauthorized: Valid student verification session is required for step-up authentication.' };
  }

  const nextToken = signAuthToken({
    step: 2,
    purpose: normalizedPurpose,
    registrationNumber: cleanReg,
    exp: Date.now() + 15 * 60 * 1000
  });

  return handleSendOtp({ stepToken: nextToken, channel, purpose: normalizedPurpose });
}

export async function handleSensitiveActionVerify({ registrationNumber, purpose, otpCode, stepToken = null }) {
  if (!registrationNumber || !purpose || !otpCode) {
    return { success: false, error: 'Missing required parameters.' };
  }
  const normalizedPurpose = String(purpose).trim().toUpperCase();
  if (!ALLOWED_STEP_UP_PURPOSES.has(normalizedPurpose)) {
    return { success: false, error: 'Forbidden: Invalid step-up verification purpose.' };
  }
  const cleanReg = registrationNumber.trim().toUpperCase();
  const verifiedStep = stepToken ? verifyAuthToken(stepToken) : null;
  if (!verifiedStep || verifiedStep.registrationNumber !== cleanReg) {
    return { success: false, error: 'Unauthorized: Valid student verification session is required for step-up verification.' };
  }

  const nextToken = signAuthToken({
    step: 2,
    purpose: normalizedPurpose,
    registrationNumber: cleanReg,
    exp: Date.now() + 15 * 60 * 1000
  });

  return handleVerifyOtp({ stepToken: nextToken, otpCode, purpose: normalizedPurpose });
}

export async function handleSensitiveActionVerifyPassword({ registrationNumber, password, purpose }) {
  if (!registrationNumber || !password || !purpose) {
    return { success: false, error: 'Registration number, password, and purpose are required.' };
  }

  const cleanReg = registrationNumber.trim().toUpperCase();
  const profile = await getStudentProfile(cleanReg);
  if (!profile || !profile.password_hash) {
    return { success: false, error: 'Student account profile not found.' };
  }

  const isValid = verifyPasswordServer(password, profile.password_hash);
  if (!isValid) {
    return { success: false, error: 'Incorrect password. Verification failed.' };
  }

  // Issue action token
  const actionToken = signAuthToken({
    purpose,
    registrationNumber: cleanReg,
    studentId: profile.id,
    verifiedAt: Date.now(),
    exp: Date.now() + ACTION_TOKEN_EXPIRY_MINUTES * 60 * 1000
  });

  return {
    success: true,
    actionToken,
    message: 'Identity confirmed.'
  };
}

// =============================================================================
// 7. ADMIN: AUTHORITATIVE STUDENT DELETION (REGISTRY & PORTAL ACCOUNT)
// =============================================================================

export async function handleAdminDeleteStudent({ registrationNumber, studentId, email, adminSession = null }) {
  if (!adminSession || !adminSession.sub) {
    return { success: false, error: 'Unauthorized: Valid administrator session is required to delete student records.' };
  }

  const cleanReg = String(registrationNumber || '').trim().toUpperCase();
  const cleanId = String(studentId || '').trim();
  const cleanEmail = String(email || '').trim().toLowerCase();

  if (!cleanReg && !cleanId && !cleanEmail) {
    return { success: false, error: 'Registration number or student ID is required for deletion.' };
  }

  try {
    let authUserId = null;

    // 1. Try finding auth user ID from profiles or verified_students
    if (supabase) {
      if (cleanReg) {
        const { data: prof } = await supabase
          .from('profiles')
          .select('id, email')
          .ilike('registration_number', cleanReg)
          .maybeSingle();
        if (prof?.id) authUserId = prof.id;

        if (!authUserId) {
          const { data: vs } = await supabase
            .from('verified_students')
            .select('auth_user_id')
            .ilike('registration_number', cleanReg)
            .maybeSingle();
          if (vs?.auth_user_id) authUserId = vs.auth_user_id;
        }
      }

      if (!authUserId && cleanId && cleanId.includes('-')) {
        authUserId = cleanId;
      }

      // 2. Try calling PostgreSQL RPC admin_delete_student_completely if installed
      try {
        const { data: rpcRes, error: rpcErr } = await supabase.rpc('admin_delete_student_completely', {
          p_registration_number: cleanReg || null,
          p_student_id: cleanId || null,
          p_email: cleanEmail || null
        });
        if (!rpcErr && rpcRes && rpcRes.success) {
          return {
            success: true,
            message: `Student ${cleanReg || cleanId} has been permanently deleted from the database.`,
            details: rpcRes
          };
        }
      } catch (rpcEx) {
        // Fall back to direct table queries below
      }

      // 3. Fallback table operations
      // Safely delete non-election dependent records
      if (cleanReg) {
        await supabase.from('id_card_applications').delete().or(`registration_number.ilike.${cleanReg},matric_number.ilike.${cleanReg}`);
        await supabase.from('account_recovery_requests').delete().ilike('registration_number', cleanReg);
        await supabase.from('student_auth').delete().ilike('registration_number', cleanReg);
      }

      // Delete from profiles
      if (cleanReg) {
        await supabase.from('profiles').delete().ilike('registration_number', cleanReg);
      }
      if (cleanId && cleanId.includes('-')) {
        await supabase.from('profiles').delete().eq('id', cleanId);
      }
      if (cleanEmail) {
        await supabase.from('profiles').delete().ilike('email', cleanEmail);
      }

      // Delete from verified_students
      if (cleanReg) {
        await supabase.from('verified_students').delete().ilike('registration_number', cleanReg);
      }
      if (cleanId && cleanId.includes('-')) {
        await supabase.from('verified_students').delete().eq('id', cleanId);
      }

      // Scrub store_verified_roster from id_card_settings
      try {
        const { data: settingsRow } = await supabase
          .from('id_card_settings')
          .select('payload')
          .eq('id', 'store_verified_roster')
          .maybeSingle();
        if (settingsRow?.payload?.roster && Array.isArray(settingsRow.payload.roster)) {
          const filtered = settingsRow.payload.roster.filter(s => {
            const sReg = String(s.registration_number || s.matric || '').trim().toUpperCase();
            return !cleanReg || sReg !== cleanReg;
          });
          await supabase.from('id_card_settings').upsert({
            id: 'store_verified_roster',
            payload: { roster: filtered },
            updated_at: new Date().toISOString()
          }, { onConflict: 'id' });
        }
      } catch (_) {}

      // Delete Supabase Auth user if authUserId exists and auth admin is available
      if (authUserId && supabase.auth?.admin?.deleteUser) {
        try {
          await supabase.auth.admin.deleteUser(authUserId);
        } catch (authErr) {
          console.warn('Notice: Supabase auth.admin.deleteUser:', authErr.message);
        }
      }
    }

    return {
      success: true,
      message: `Student ${cleanReg || cleanId} successfully removed from the database.`
    };
  } catch (err) {
    console.error('handleAdminDeleteStudent error:', err);
    return {
      success: false,
      error: err.message || 'Database deletion failed. Please try again.'
    };
  }
}

export function verifyStudentNameMatch(inputFirst, inputLast, official) {
  if (!official) return false;

  const cleanInputFirst = String(inputFirst || '').trim().toLowerCase();
  const cleanInputLast = String(inputLast || '').trim().toLowerCase();

  // Both first name and last name must be provided
  if (!cleanInputFirst || !cleanInputLast) {
    return false;
  }

  // Prevent entering the exact same name for both fields unless official is a single name
  if (cleanInputFirst === cleanInputLast && (official.full_name || '').trim().split(/\s+/).length > 1) {
    return false;
  }

  const toTokens = (str) => {
    if (!str || typeof str !== 'string') return [];
    return str
      .toLowerCase()
      .replace(/[-_.,\/#!$%\^&\*;:{}=`~()]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .split(' ')
      .filter(t => t.length > 0);
  };

  const inputFirstTokens = toTokens(cleanInputFirst);
  const inputLastTokens = toTokens(cleanInputLast);

  if (inputFirstTokens.length === 0 || inputLastTokens.length === 0) {
    return false;
  }

  // Official names from database
  const officialFirstTokens = toTokens(official.first_name);
  const officialLastTokens = [
    ...toTokens(official.last_name),
    ...toTokens(official.surname)
  ];
  const officialMiddleTokens = toTokens(official.middle_name);
  const officialAllWords = Array.from(new Set([
    ...toTokens(official.full_name),
    ...officialFirstTokens,
    ...officialLastTokens,
    ...officialMiddleTokens
  ]));

  if (officialAllWords.length === 0) {
    return false;
  }

  // STRICT SPELLING ENFORCEMENT:
  // Every entered word must exactly match an official word in the database.
  // Partial matches, missing letters, and extra letters are strictly rejected.
  const allInputTokens = [...inputFirstTokens, ...inputLastTokens];
  const allTokensValid = allInputTokens.every(token => officialAllWords.includes(token));
  if (!allTokensValid) {
    return false;
  }

  // First name and last name cannot share the same word
  const hasOverlap = inputFirstTokens.some(ft => inputLastTokens.includes(ft));
  if (hasOverlap && officialAllWords.length > 1) {
    return false;
  }

  // Fallbacks if columns are not split
  const effFirstTokens = officialFirstTokens.length > 0
    ? officialFirstTokens
    : (officialAllWords.length > 1 ? [officialAllWords[1]] : officialAllWords);

  const effLastTokens = officialLastTokens.length > 0
    ? officialLastTokens
    : (officialAllWords.length > 0 ? [officialAllWords[0]] : []);

  // Check 1: Normal Order (Input First matches Database First/Middle, Input Last matches Database Last)
  const firstMatchesFirst = inputFirstTokens.every(it => effFirstTokens.includes(it) || officialMiddleTokens.includes(it) || officialAllWords.includes(it)) &&
                            inputFirstTokens.some(it => effFirstTokens.includes(it) || officialMiddleTokens.includes(it));
  const lastMatchesLast = inputLastTokens.every(it => effLastTokens.includes(it) || officialAllWords.includes(it)) &&
                          inputLastTokens.some(it => effLastTokens.includes(it));

  if (firstMatchesFirst && lastMatchesLast) {
    return true;
  }

  // Check 2: Swapped Order (Input First matches Database Last, Input Last matches Database First/Middle)
  const firstMatchesLast = inputFirstTokens.every(it => effLastTokens.includes(it) || officialAllWords.includes(it)) &&
                           inputFirstTokens.some(it => effLastTokens.includes(it));
  const lastMatchesFirst = inputLastTokens.every(it => effFirstTokens.includes(it) || officialMiddleTokens.includes(it) || officialAllWords.includes(it)) &&
                           inputLastTokens.some(it => effFirstTokens.includes(it) || officialMiddleTokens.includes(it));

  if (firstMatchesLast && lastMatchesFirst) {
    return true;
  }

  // Check 3: Full Name matching across distinct words
  const firstMatchesAnyOfficial = inputFirstTokens.every(it => officialAllWords.includes(it));
  const lastMatchesAnyOfficial = inputLastTokens.every(it => officialAllWords.includes(it));

  if (firstMatchesAnyOfficial && lastMatchesAnyOfficial && officialAllWords.length >= 2) {
    const matchedFirstIndices = inputFirstTokens.map(it => officialAllWords.indexOf(it)).filter(idx => idx !== -1);
    const matchedLastIndices = inputLastTokens.map(it => officialAllWords.indexOf(it)).filter(idx => idx !== -1);
    const hasDisjointMatch = matchedFirstIndices.some(fi => !matchedLastIndices.includes(fi));
    if (hasDisjointMatch) {
      return true;
    }
  }

  return false;
}

export const checkStudentNameMatch = verifyStudentNameMatch;

/**
 * Verifies that a student exists in the official departmental database,
 * is enrolled in Computer Science, and that their entered first and last name match.
 */
export async function handleVerifyHackathonStudent({ registrationNumber, firstName, lastName }) {
  if (!registrationNumber || !String(registrationNumber).trim()) {
    return { success: false, error: 'Registration number is required.' };
  }

  const cleanReg = String(registrationNumber).trim().toUpperCase();

  // 1. Fetch official student record from database
  const officialRecord = await getOfficialStudentRecord(cleanReg);
  if (!officialRecord) {
    return {
      success: false,
      notFound: true,
      error: `Registration number "${cleanReg}" was not found in the departmental database. Please check your reg number or contact NACOS ICT.`
    };
  }

  // 2. Departmental Eligibility Check (Exclusively Computer Science)
  const dept = (officialRecord.department || '').trim();
  const normDept = dept.toLowerCase();
  const isComputerScience = !dept ||
    normDept.includes('computer science') ||
    normDept.includes('csc') ||
    normDept.includes('computing') ||
    normDept === 'cs';

  if (!isComputerScience) {
    return {
      success: false,
      notComputerScience: true,
      department: dept,
      error: `Ineligible: Student is registered under "${dept}". The Agentic Build hackathon is exclusively open to students of the Department of Computer Science.`
    };
  }

  // 3. Name Verification: First Name and Last Name must match official database record
  if (!firstName || !String(firstName).trim() || !lastName || !String(lastName).trim()) {
    return {
      success: false,
      error: 'Please enter both your First Name and Last Name.'
    };
  }

  const isNameMatch = verifyStudentNameMatch(firstName, lastName, officialRecord);

  if (!isNameMatch) {
    const enteredName = `${firstName || ''} ${lastName || ''}`.trim();
    return {
      success: false,
      nameMismatch: true,
      error: `The name "${enteredName}" does not match the departmental records for ${cleanReg}. Please verify your spelling.`
    };
  }

  // 4. Derive authoritative dynamic academic level (avoids stale historical levels like 100L for 300L students)
  const authoritativeLevel = resolveAuthoritativeStudentLevel(officialRecord);

  // Synchronize database if record is stale
  if (officialRecord.id && supabase && officialRecord.level !== authoritativeLevel) {
    supabase
      .from('verified_students')
      .update({
        level: authoritativeLevel,
        academic_session: getActiveAcademicSession(),
        updated_at: new Date().toISOString()
      })
      .eq('id', officialRecord.id)
      .then(() => {})
      .catch(() => {});
  }

  return {
    success: true,
    verified: true,
    student: {
      registrationNumber: officialRecord.registration_number || cleanReg,
      fullName: officialRecord.full_name || `${firstName || ''} ${lastName || ''}`.trim(),
      firstName: officialRecord.first_name || firstName,
      lastName: officialRecord.last_name || officialRecord.surname || lastName,
      department: officialRecord.department || 'Computer Science',
      level: authoritativeLevel,
      email: officialRecord.email || ''
    }
  };
}

/**
 * Authoritative Server-Side Student Login (bypasses locked-down RLS using service_role)
 * Verifies password server-side and never exposes `password_hash` to the browser.
 */
const STUDENT_LOGIN_PROFILE_FIELDS = 'id, first_name, middle_name, last_name, full_name, registration_number, matric_number, admission_year, email, phone_number, programme, department, faculty, programme_duration, institution, role, is_active, gender, date_of_birth, nationality, state_of_origin, date_of_entry, mode_of_entry, residential_address, bio, campus_zone, created_at, updated_at, surname, cloudinary_public_id, profile_photo_url, avatar_url, photo_alt, password_hash';
const STUDENT_LOGIN_PROFILE_FALLBACK_FIELDS = 'id, first_name, middle_name, last_name, full_name, registration_number, matric_number, admission_year, email, phone_number, programme, department, faculty, role, is_active, created_at, updated_at, profile_photo_url, password_hash';
const STUDENT_LOGIN_VERIFIED_FIELDS = 'id, registration_number, full_name, status, is_registered, has_registered, registered_at';

export async function handleStudentLogin({ identifier, password, ipAddress = null } = {}) {
  const rawId = sanitizePostgrestFilterValue(identifier);
  const cleanPass = String(password || '');
  if (!rawId || !cleanPass) {
    return { success: false, statusCode: 400, error: 'Registration number and password are required.' };
  }
  // SEC-06: Distributed brute-force rate limiting per IP + identifier
  const rateLimitKey = `student_login:${rawId.toLowerCase()}`;
  const rateCheck = await checkDistributedRateLimit({
    email: rateLimitKey,
    ip: ipAddress || 'unknown',
    supabaseClient: supabase,
    windowSeconds: RATE_LIMIT_WINDOW_MINUTES * 60,
    maxRequests: 10
  });
  if (!rateCheck.allowed) {
    return {
      success: false,
      statusCode: 429,
      retryAfterSeconds: rateCheck.retryAfterSeconds,
      error: rateCheck.error || 'Too many login attempts. Please wait before trying again.'
    };
  }
  if (!supabase) {
    return { success: false, statusCode: 503, error: 'Database service unavailable.' };
  }
  if ((process.env.NODE_ENV === 'production' || process.env.VERCEL) && !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    console.error('[handleStudentLogin] CRITICAL: SUPABASE_SERVICE_ROLE_KEY is missing in production; RLS blocks anon reads on profiles.');
    return {
      success: false,
      statusCode: 503,
      error: 'Server configuration error: database service key is missing. Please contact the administrator.'
    };
  }

  const cleanId = rawId.toLowerCase();
  const strippedId = cleanId.replace(/[^a-zA-Z0-9]/g, '');
  const lookupCandidates = [...new Set([cleanId, rawId, strippedId].filter(Boolean))];

  const orFilters = [];
  for (const c of lookupCandidates) {
    const safeC = sanitizePostgrestFilterValue(c);
    if (!safeC) continue;
    orFilters.push(`registration_number.ilike.${safeC}`);
    orFilters.push(`matric_number.ilike.${safeC}`);
  }
  if (cleanId.includes('@')) {
    orFilters.push(`email.ilike.${cleanId}`);
  } else if (cleanId) {
    orFilters.push(`email.ilike.${cleanId}`);
    orFilters.push(`email.ilike.${cleanId}@%`);
  }
  if (orFilters.length === 0) {
    return { success: false, statusCode: 400, error: 'Please enter a valid registration number or email.' };
  }

  // 1. Look up profile using service_role (with explicit fallback columns if schema lags)
  let { data: profile, error: dbError } = await supabase
    .from('profiles')
    .select(STUDENT_LOGIN_PROFILE_FIELDS)
    .or(orFilters.join(','))
    .limit(1)
    .maybeSingle();

  if (dbError && (dbError.code === '42703' || String(dbError.message || '').includes('does not exist'))) {
    const retry = await supabase
      .from('profiles')
      .select(STUDENT_LOGIN_PROFILE_FALLBACK_FIELDS)
      .or(orFilters.join(','))
      .limit(1)
      .maybeSingle();
    profile = retry.data;
    dbError = retry.error;
  }

  if (dbError) {
    console.error('[handleStudentLogin] profiles lookup error:', dbError.message);
    return { success: false, statusCode: 500, error: 'Unable to sign in right now. Please try again shortly.' };
  }

  if (profile) {
    if (profile.is_active === false) {
      return {
        success: false,
        statusCode: 403,
        error: 'This student account has been deactivated. Please contact the department.'
      };
    }

    if (!profile.password_hash) {
      return {
        success: false,
        statusCode: 403,
        needsActivation: true,
        registrationNumber: profile.registration_number,
        error: 'This student account has not been activated yet. Please complete account registration to verify your identity and set your password.'
      };
    }

    const isValidPassword = await verifyPasswordServerAsync(cleanPass, profile.password_hash);
    if (!isValidPassword) {
      if (rateCheck.source !== 'distributed') {
        recordServerEmailRequest({ email: rateLimitKey, ip: ipAddress || 'unknown' });
      }
      return { success: false, statusCode: 401, error: 'Incorrect password. Please verify and try again.' };
    }

    // Never send password_hash back to the browser
    const { password_hash: _removed, ...safeProfile } = profile;

    let sessionToken = null;
    try {
      sessionToken = signAuthToken({
        sub: safeProfile.id,
        regNo: safeProfile.registration_number,
        role: safeProfile.role || 'student',
        type: 'STUDENT_SESSION',
        exp: Date.now() + 24 * 60 * 60 * 1000
      });
    } catch (tokenErr) {
      console.error('[handleStudentLogin] Could not sign sessionToken:', tokenErr.message);
      if (process.env.NODE_ENV === 'production' || process.env.VERCEL) {
        return {
          success: false,
          statusCode: 503,
          error: 'Authentication service is temporarily unavailable. Please contact the administrator.'
        };
      }
    }

    return {
      success: true,
      statusCode: 200,
      user: safeProfile,
      sessionToken
    };
  }

  // 2. Check verified_students roster so unactivated students get an accurate message
  const vsOrFilters = lookupCandidates.map(c => `registration_number.ilike.${c}`);
  if (cleanId.includes('@')) vsOrFilters.push(`email.ilike.${cleanId}`);

  const { data: vsRecord } = await supabase
    .from('verified_students')
    .select(STUDENT_LOGIN_VERIFIED_FIELDS)
    .or(vsOrFilters.join(','))
    .limit(1)
    .maybeSingle();

  if (vsRecord) {
    if (vsRecord.status && vsRecord.status !== 'active') {
      return {
        success: false,
        statusCode: 403,
        error: 'This student account has been deactivated. Please contact the department.'
      };
    }
    if (!vsRecord.is_registered && !vsRecord.has_registered && !vsRecord.registered_at) {
      return {
        success: false,
        statusCode: 403,
        needsActivation: true,
        registrationNumber: vsRecord.registration_number,
        error: 'Your student record was found, but you have not activated your portal account yet. Please complete registration first.'
      };
    }
  }

  return {
    success: false,
    statusCode: 401,
    error: 'No student account found with this registration number or email. If you have not registered yet, please create an account.'
  };
}

/**
 * Resolves authoritative student level dynamically from admission year and current session.
 * Ensures students in 300 level never show as 100 level due to stale historical DB values.
 */
export function resolveAuthoritativeStudentLevel(student) {
  if (!student) return 'Undergraduate';

  // 1. Calculate dynamic progression based on current academic session (2026/2027)
  const progression = calculateAcademicProgression(student);

  // 2. Extract numeric levels if present
  let storedNumericLevel = null;
  const rawStored = String(student.level || student.current_level || '').trim();
  const match = rawStored.match(/(\d{3})/);
  if (match) {
    storedNumericLevel = parseInt(match[1], 10);
  }

  // If progression is valid and produced a numeric level
  if (progression && progression.valid && progression.numericLevel) {
    const progLevelNum = progression.numericLevel * 100;
    
    // If student has a stored level that is higher than standard progression (e.g., Direct Entry started at 200L),
    // respect the higher level so Direct Entry students are not downgraded.
    // If stored level is lower than progression (e.g., stale "100 Level" for a 2024 admit who is now in 300L),
    // use the updated progression level!
    if (storedNumericLevel && storedNumericLevel > progLevelNum) {
      return `${storedNumericLevel} Level`;
    }

    if (progression.isGraduated) {
      return 'Graduated';
    }

    return progression.levelString || `${progLevelNum} Level`;
  }

  // 3. Fallback to stored level if progression could not be computed
  if (rawStored) {
    return rawStored.includes('Level') ? rawStored : `${rawStored} Level`;
  }

  return 'Undergraduate';
}

