/**
 * @file packages/supabase/src/server/adminAuthApi.js
 * Authoritative Server-Side Production Admin Authentication & Management Engine
 * 
 * Provides:
 * 1. Database-backed credentials verification against `admin_scopes`.
 * 2. Strict 1-hour session token issuance with HMAC-SHA256 signature and tamper-proofing.
 * 3. Server-side session verification that checks database status (immediate suspension/deletion revocation).
 * 4. Password reset via 6-digit OTP dispatched through transactional Resend email.
 * 5. Full Admin Management: Add, List, Suspend, Reactivate, Delete, and Resend Invite.
 * 6. Critical safeguards: Self-deletion prevention, last super-admin protection, election data isolation.
 */

import './loadEnv.js';
import crypto from 'crypto';
import { supabase } from '../client.js';
import { dispatchEmail, checkDistributedRateLimit, recordServerEmailRequest } from './emailDispatcher.js';
import {
  hashPasswordServer,
  verifyPasswordServer,
  verifyPasswordServerAsync,
  hashOtpServer,
  maskEmail
} from './studentAuthApi.js';
import { renderAdminAssignmentEmail } from './emailTemplates.js';
import { resolveAppUrlsForOrigin } from '../../../config/urls.js';

const ONE_HOUR_MS = 60 * 60 * 1000;
const OTP_EXPIRY_MINUTES = 15;
const RATE_LIMIT_WINDOW_MINUTES = 15;
const RATE_LIMIT_MAX_ATTEMPTS = 5;

const ADMIN_SCOPE_FIELDS = 'id, user_id, email, password_hash, full_name, role, scope, permissions, assigned_level, is_active, created_at, updated_at, last_login_at';

/**
 * Returns a deterministic registration_number for otp_verifications that strictly satisfies VARCHAR(30)
 */
export function getAdminOtpRegNumber(adminId) {
  if (!adminId) return 'ADMIN';
  const clean = String(adminId).replace(/^admin-/, '');
  return `ADM-${clean}`.slice(0, 30);
}

/**
 * Authoritatively determines if an administrator record or session holds Super Admin privileges.
 */
export function isSuperAdminScope(admin) {
  if (!admin) return false;
  const role = String(admin.role || '').toLowerCase().trim();
  const scope = String(admin.scope || '').toLowerCase().trim();
  const perms = Array.isArray(admin.permissions) ? admin.permissions : [];
  return Boolean(
    admin.is_super_admin === true ||
    scope === 'super_admin' ||
    scope === 'superadmin' ||
    scope === 'all' ||
    role === 'super_admin' ||
    role === 'superadmin' ||
    role === 'super admin' ||
    perms.includes('*') ||
    perms.includes('all') ||
    perms.includes('super_admin') ||
    perms.includes('admins.manage')
  );
}

/**
 * Resolves server-only signing secrets for HMAC verification.
 * Never includes public anon keys or hardcoded strings in production.
 */
export function getAuthSecrets() {
  const list = [process.env.SESSION_SECRET].filter(Boolean);
  if (list.length > 0) return Array.from(new Set(list));
  if (process.env.NODE_ENV === 'production' || process.env.VERCEL) {
    throw new Error('CRITICAL: SESSION_SECRET environment variable is required in production.');
  }
  return [];
}

function timingSafeEqualStr(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

// =============================================================================
// 1. CRYPTOGRAPHIC ADMIN SESSION TOKEN HELPERS
// =============================================================================

/**
 * Signs an admin session payload with an HMAC-SHA256 signature.
 * Enforces strict 1-hour expiration timestamp.
 */
export function signAdminToken(adminData, customLifetimeMs = ONE_HOUR_MS) {
  const now = Date.now();
  const lifetime = Math.min(customLifetimeMs, ONE_HOUR_MS); // Never exceed 60 minutes
  const isSuper = isSuperAdminScope(adminData);
  const payload = {
    sub: adminData.id,
    user_id: adminData.user_id || adminData.id,
    email: (adminData.email || '').toLowerCase().trim(),
    full_name: adminData.full_name,
    role: adminData.role,
    scope: adminData.scope,
    assigned_level: adminData.assigned_level || 'all',
    permissions: adminData.permissions || [],
    is_super_admin: isSuper,
    iat: now,
    exp: now + lifetime
  };

  const jsonStr = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const secrets = getAuthSecrets();
  if (secrets.length === 0) {
    throw new Error('SESSION_SECRET must be configured before issuing admin session tokens.');
  }
  const secret = secrets[0];
  const signature = crypto.createHmac('sha256', secret).update(jsonStr).digest('base64url');
  return {
    token: `${jsonStr}.${signature}`,
    expiresAt: payload.exp,
    payload
  };
}

/**
 * Verifies the HMAC-SHA256 signature against candidate secrets and checks absolute expiration.
 */
export function verifyAdminToken(token) {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;

  const [jsonStr, signature] = parts;
  let secrets;
  try {
    secrets = getAuthSecrets();
  } catch (_) {
    return null;
  }

  let validSig = false;
  for (const sec of secrets) {
    const expectedSig = crypto.createHmac('sha256', sec).update(jsonStr).digest('base64url');
    if (timingSafeEqualStr(signature, expectedSig)) {
      validSig = true;
      break;
    }
  }

  if (!validSig) return null;

  try {
    const payload = JSON.parse(Buffer.from(jsonStr, 'base64url').toString('utf8'));
    if (!payload.exp || Date.now() > payload.exp) {
      return null; // Expired (strictly > 60 mins)
    }
    return payload;
  } catch (_) {
    return null;
  }
}

// =============================================================================
// 2. AUTHORITATIVE ADMIN LOGIN & VERIFICATION
// =============================================================================

/**
 * Authenticates an administrator against the database `admin_scopes` table.
 * Enforces:
 * - Real password hash verification (PBKDF2 or secure SHA-256).
 * - Active status (`is_active === true`).
 * - Platform scope validation (`main_website`, `student_portal`, `electoral_admin`).
 * - Strict 60-minute session issuance.
 */
export async function handleAdminLogin({ email, password, targetPlatform = 'website', ipAddress = null }) {
  if (!email || !password) {
    return { success: false, statusCode: 400, error: 'Email and password are required.' };
  }

  const cleanEmail = email.trim().toLowerCase();

  // SEC-06: Distributed brute-force rate limiting per IP + admin email
  const rateLimitKey = `admin_login:${cleanEmail}`;
  const rateCheck = await checkDistributedRateLimit({
    email: rateLimitKey,
    ip: ipAddress || 'unknown',
    supabaseClient: supabase,
    windowSeconds: RATE_LIMIT_WINDOW_MINUTES * 60,
    maxRequests: RATE_LIMIT_MAX_ATTEMPTS
  });
  if (!rateCheck.allowed) {
    return {
      success: false,
      statusCode: 429,
      retryAfterSeconds: rateCheck.retryAfterSeconds,
      error: rateCheck.error || 'Too many login attempts. Please wait 15 minutes before retrying.'
    };
  }

  if (!supabase) {
    return { success: false, statusCode: 503, error: 'Database service unavailable. Please check server configuration.' };
  }

  // 1. Fetch live admin record directly from Supabase
  const { data: adminRecord, error: dbErr } = await supabase
    .from('admin_scopes')
    .select(ADMIN_SCOPE_FIELDS)
    .ilike('email', cleanEmail)
    .maybeSingle();

  if (dbErr) {
    console.error('[Admin Auth DB Error]:', dbErr);
    return { success: false, error: 'Database query failed during admin authentication.' };
  }

  if (!adminRecord) {
    return {
      success: false,
      error: 'Invalid administrative credentials. Access restricted to authorized NACOS administrators.'
    };
  }

  // 2. Strict Suspension Check
  if (adminRecord.is_active === false) {
    return {
      success: false,
      error: 'Account Suspended: Your administrative privileges have been revoked or deactivated. Contact the Super Administrator.'
    };
  }

  // 3. Platform Scoping Check
  const isSuperAdmin = adminRecord.scope === 'super_admin' || adminRecord.role === 'super_admin' || adminRecord.role === 'superadmin';
  const role = (adminRecord.role || '').toLowerCase();
  const scope = (adminRecord.scope || '').toLowerCase();

  let isAllowed = isSuperAdmin;
  if (!isAllowed) {
    if (targetPlatform === 'website' || targetPlatform === 'main_website' || targetPlatform === 'cms') {
      isAllowed = 
        scope === 'main_website' || 
        scope === 'website' || 
        scope === 'cms' || 
        scope === 'all' ||
        role === 'website_admin' || 
        role === 'cms_admin' ||
        role === 'admin';
    } else if (targetPlatform === 'portal' || targetPlatform === 'student_portal') {
      isAllowed = 
        scope === 'student_portal' || 
        scope === 'portal' || 
        scope === 'electoral_admin' ||
        scope === 'electra_admin' ||
        scope === 'electra' ||
        scope === 'all' ||
        role === 'portal_admin' || 
        role === 'electoral_admin' ||
        role === 'isec_admin' || 
        role === 'course_adviser' ||
        role === 'hod' ||
        role === 'dean' ||
        role === 'admin';
    } else if (targetPlatform === 'electra' || targetPlatform === 'electoral_admin' || targetPlatform === 'election') {
      isAllowed = 
        scope === 'electoral_admin' || 
        scope === 'electra_admin' || 
        scope === 'electra' || 
        scope === 'all' ||
        role === 'electoral_admin' || 
        role === 'isec_admin' ||
        role === 'admin';
    } else if (targetPlatform === 'any' || !targetPlatform) {
      isAllowed = Boolean(scope || role);
    } else {
      isAllowed = false;
    }
  }

  if (!isAllowed) {
    return {
      success: false,
      error: `Access Denied: Your account holds the '${adminRecord.scope || adminRecord.role}' scope and is not authorized to access the ${targetPlatform} administration console.`
    };
  }

  // 4. Verify password against stored hash in database
  if (!adminRecord.password_hash) {
    return {
      success: false,
      error: 'Administrative password has not been established yet. Please use "Forgot Password" to receive a security code and set up your password.'
    };
  }

  const isPasswordValid = await verifyPasswordServerAsync(password, adminRecord.password_hash);

  if (!isPasswordValid) {
    if (rateCheck.source !== 'distributed') {
      recordServerEmailRequest({ email: rateLimitKey, ip: ipAddress || 'unknown' });
    }
    return {
      success: false,
      statusCode: 401,
      error: 'Invalid password. Please verify your administrative credentials or use "Forgot Password" to reset.'
    };
  }

  // 5. Update last_login_at in database
  const nowIso = new Date().toISOString();
  await supabase
    .from('admin_scopes')
    .update({ last_login_at: nowIso, updated_at: nowIso })
    .eq('id', adminRecord.id);

  // 6. Sign 1-hour session token
  const { token, expiresAt, payload } = signAdminToken(adminRecord, ONE_HOUR_MS);

  const sessionData = {
    token,
    user_id: adminRecord.user_id || adminRecord.id,
    id: adminRecord.id,
    email: adminRecord.email,
    full_name: adminRecord.full_name,
    name: adminRecord.full_name,
    scope: adminRecord.scope,
    role: adminRecord.role,
    assigned_level: adminRecord.assigned_level || 'all',
    permissions: adminRecord.permissions || [],
    is_super_admin: isSuperAdmin,
    logged_in_at: nowIso,
    expires_at: expiresAt
  };

  return {
    success: true,
    session: sessionData,
    admin: sessionData,
    token
  };
}

/**
 * Validates an active admin token against the database ground truth.
 * Immediately rejects if the session has exceeded 1 hour or if the account
 * was suspended/deleted in the database.
 */
export async function handleVerifyAdminSession({ token }) {
  const verified = verifyAdminToken(token);
  if (!verified) {
    return {
      valid: false,
      error: 'Session expired or invalid. Please sign in again.'
    };
  }

  // Query live status from database
  if (supabase) {
    const { data: dbAdmin, error } = await supabase
      .from('admin_scopes')
      .select('id, email, full_name, scope, role, permissions, is_active, assigned_level')
      .eq('id', verified.sub)
      .maybeSingle();

    if (error || !dbAdmin) {
      return { valid: false, error: 'Administrator account no longer exists in database.' };
    }

    if (dbAdmin.is_active === false) {
      return { valid: false, error: 'Account has been suspended by the Super Administrator.' };
    }

    return {
      valid: true,
      admin: {
        ...verified,
        full_name: dbAdmin.full_name,
        role: dbAdmin.role,
        scope: dbAdmin.scope,
        assigned_level: dbAdmin.assigned_level || 'all',
        permissions: dbAdmin.permissions || []
      }
    };
  }

  return { valid: true, admin: verified };
}

// =============================================================================
// 3. ADMIN PASSWORD RESET VIA TRANSACTIONAL EMAIL
// =============================================================================

/**
 * Initiates an administrative password reset.
 * Sends a 6-digit verification code to the admin's official email via Resend.
 */
export async function handleAdminForgotPassword({ email, ipAddress = null }) {
  if (!email || !email.trim()) {
    return { success: false, error: 'Please enter your administrator email address.' };
  }

  const cleanEmail = email.trim().toLowerCase();

  if (!supabase) {
    return { success: false, error: 'Database service unavailable.' };
  }

  // 1. Verify admin exists in database
  const { data: adminRecord } = await supabase
    .from('admin_scopes')
    .select('id, email, full_name, role, scope, is_active')
    .ilike('email', cleanEmail)
    .maybeSingle();

  if (!adminRecord) {
    // Return friendly error
    return {
      success: false,
      error: 'No administrator account found with that email address. Contact the Super Administrator.'
    };
  }

  if (adminRecord.is_active === false) {
    return {
      success: false,
      error: 'This administrator account is currently suspended. Please contact the Super Administrator.'
    };
  }

  // 2. Rate limiting check removed per operational requirements so administrators can receive codes reliably without lockout.
  const adminReg = getAdminOtpRegNumber(adminRecord.id);
  const legacyReg = `ADMIN-${adminRecord.id}`.slice(0, 30);

  // 3. Invalidate old expired challenges (> 15 minutes) for this administrator
  // Retaining recent unverified challenges within the 15-minute window ensures that any code
  // dispatched to this administrator's verified email can be accepted, preventing race conditions from email delivery delays.
  try {
    const expiredCutoff = new Date(Date.now() - OTP_EXPIRY_MINUTES * 60 * 1000).toISOString();
    await supabase
      .from('otp_verifications')
      .update({ is_used: true })
      .or(`destination_full.ilike.${cleanEmail},registration_number.ilike.${adminReg},registration_number.ilike.${legacyReg},registration_number.ilike.${cleanEmail}`)
      .lt('created_at', expiredCutoff);
  } catch (_) {}

  // 4. Generate secure 6-digit OTP
  const randomBytes = crypto.randomBytes(3);
  const otpCode = ((randomBytes.readUIntBE(0, 3) % 900000) + 100000).toString();
  const otpHash = hashOtpServer(otpCode);
  const expiresAt = new Date(Date.now() + OTP_EXPIRY_MINUTES * 60 * 1000).toISOString();

  // 5. Save to otp_verifications table with registration_number fitting VARCHAR(30)
  const { error: insertErr } = await supabase.from('otp_verifications').insert([{
    registration_number: adminReg,
    channel: 'email',
    destination: maskEmail(cleanEmail),
    destination_full: cleanEmail,
    otp_hash: otpHash,
    expires_at: expiresAt,
    attempts: 0,
    max_attempts: 15,
    is_used: false,
    ip_address: JSON.stringify({ purpose: 'ADMIN_PASSWORD_RESET', clientIp: ipAddress, adminId: adminRecord.id }),
    created_at: new Date().toISOString()
  }]);

  if (insertErr) {
    console.error('[Admin Forgot Password OTP Insert Error]:', insertErr);
  }

  // 6. Dispatch transactional email via Resend
  const adminName = adminRecord.full_name || 'Administrator';
  const roleTitle = adminRecord.role || 'Admin Officer';

  try {
    await dispatchEmail({
      type: 'admin_password_reset',
      to: cleanEmail,
      code: otpCode,
      adminName,
      roleTitle,
      scope: adminRecord.scope || 'student_portal',
      expiryMinutes: OTP_EXPIRY_MINUTES
    });
  } catch (emailErr) {
    console.error('[Admin Forgot Password Email Error]:', emailErr);
  }

  return {
    success: true,
    maskedEmail: maskEmail(cleanEmail),
    expiresAt
  };
}

/**
 * Confirms OTP and sets a new password for the administrator in Supabase.
 */
export async function handleAdminResetPassword({ email, otp, newPassword }) {
  if (!email || !otp || !newPassword) {
    return { success: false, error: 'Email, verification code, and new password are required.' };
  }

  if (newPassword.length < 6) {
    return { success: false, error: 'Password must be at least 6 characters long.' };
  }

  const cleanEmail = email.trim().toLowerCase();
  const cleanOtp = String(otp || '').replace(/\D/g, '').trim();

  if (!cleanOtp || cleanOtp.length !== 6) {
    return { success: false, error: 'Please enter a valid 6-digit verification code.' };
  }

  if (!supabase) {
    return { success: false, error: 'Database service unavailable.' };
  }

  // 1. Verify admin exists in database
  const { data: adminRecord, error: adminErr } = await supabase
    .from('admin_scopes')
    .select('id, email, full_name, role, is_active')
    .ilike('email', cleanEmail)
    .maybeSingle();

  if (adminErr || !adminRecord) {
    return { success: false, error: 'No administrator account found with that email address. Contact the Super Administrator.' };
  }

  if (adminRecord.is_active === false) {
    return { success: false, error: 'This administrator account is currently suspended. Please contact the Super Administrator.' };
  }

  // 2. Prepare candidate match format (salted SHA-256)
  const candidateSalted = hashOtpServer(cleanOtp).toLowerCase();

  const nowIso = new Date().toISOString();
  const nowMs = Date.now();

  const adminReg = getAdminOtpRegNumber(adminRecord.id);
  const legacyReg = `ADMIN-${adminRecord.id}`.slice(0, 30);

  // 3. Query recent verification records for this admin across all possible identification columns
  const { data: challenges, error: challengeErr } = await supabase
    .from('otp_verifications')
    .select('id, registration_number, destination_full, otp_hash, is_used, verified_at, expires_at, created_at, attempts, max_attempts')
    .or(`destination_full.ilike.${cleanEmail},registration_number.ilike.${adminReg},registration_number.ilike.${legacyReg},registration_number.ilike.${cleanEmail}`)
    .order('created_at', { ascending: false })
    .limit(50);

  if (challengeErr) {
    console.error('[Admin Reset Password Challenge Query Error]:', challengeErr);
    return { success: false, error: 'Database query error while verifying code.' };
  }

  const challengeList = challenges || [];

  // Helper matcher comparing hashes trimmed and case-insensitively
  const isMatch = (r) => {
    const storedHash = (r.otp_hash || '').trim().toLowerCase();
    return timingSafeEqualStr(storedHash, candidateSalted);
  };

  // Only consider challenges created within the last 60 minutes
  const isRecentChallenge = (r) => {
    if (!r) return false;
    const expiryMs = r.expires_at ? new Date(r.expires_at).getTime() : 0;
    const createdMs = r.created_at ? new Date(r.created_at).getTime() : 0;
    if (expiryMs > 0 && nowMs > expiryMs + 15 * 60 * 1000) return false;
    if (createdMs > 0 && nowMs - createdMs > 60 * 60 * 1000) return false;
    return true;
  };

  // Find candidate among records
  const matchedRecord = challengeList.find(isMatch);

  if (!matchedRecord) {
    // Entered code does not match any record for this admin (typo or invalid code)
    // Find the latest active, unverified, unexpired challenge to register an attempt
    const activeChallenge = challengeList.find(r => !r.verified_at && !r.is_used && isRecentChallenge(r));
    if (activeChallenge) {
      const newAttempts = (activeChallenge.attempts || 0) + 1;
      const maxAtt = activeChallenge.max_attempts || 15;
      await supabase
        .from('otp_verifications')
        .update({
          attempts: newAttempts,
          is_used: newAttempts >= maxAtt
        })
        .eq('id', activeChallenge.id);

      const remaining = Math.max(0, maxAtt - newAttempts);
      if (remaining > 0) {
        return { success: false, error: `Invalid verification code. ${remaining} attempt(s) remaining.` };
      } else {
        return { success: false, error: 'Too many incorrect attempts on this code. Please request a new verification code.' };
      }
    }

    return { success: false, error: 'Invalid or expired verification code. Please check your email or request a new code.' };
  }

  // 1. Has this code already been used to reset the password?
  if (matchedRecord.verified_at) {
    return { success: false, error: 'This verification code has already been used to reset your password. If you need to reset again, please request a new code.' };
  }

  // 2. Has this code exceeded max attempts?
  if ((matchedRecord.attempts || 0) >= (matchedRecord.max_attempts || 15)) {
    return { success: false, error: 'Too many incorrect attempts on this code. Please request a new verification code.' };
  }

  // 3. Check expiration (15 min standard + 10 min clock skew grace period)
  const expiryTime = matchedRecord.expires_at ? new Date(matchedRecord.expires_at).getTime() : 0;
  const isExpired = expiryTime > 0 && (nowMs > expiryTime + 10 * 60 * 1000);
  if (isExpired) {
    return { success: false, error: 'This verification code has expired. Please request a new code.' };
  }

  // 4. Mark matched OTP as verified and used
  await supabase
    .from('otp_verifications')
    .update({ is_used: true, verified_at: nowIso })
    .eq('id', matchedRecord.id);

  // Invalidate any other active or unverified challenges for this admin
  try {
    await supabase
      .from('otp_verifications')
      .update({ is_used: true })
      .or(`destination_full.ilike.${cleanEmail},registration_number.ilike.${adminReg},registration_number.ilike.${legacyReg},registration_number.ilike.${cleanEmail}`)
      .is('verified_at', null);
  } catch (_) {}

  // 5. Hash new password with PBKDF2
  const newHash = hashPasswordServer(newPassword);

  // 6. Update password in admin_scopes
  const { error: updateErr } = await supabase
    .from('admin_scopes')
    .update({
      password_hash: newHash,
      updated_at: new Date().toISOString()
    })
    .eq('id', adminRecord.id);

  if (updateErr) {
    console.error('[Admin Password Update Error]:', updateErr);
    return { success: false, error: 'Failed to update administrative password in database.' };
  }

  return {
    success: true,
    message: 'Your administrator password has been updated successfully. You can now sign in.'
  };
}

/**
 * Initiates direct administrative access via 6-digit Email OTP.
 * Dispatches a single-use authorization code to the administrator's official email.
 */
export async function handleAdminRequestAccessOtp({ email, ipAddress = null, targetPlatform = 'website' }) {
  if (!email || !email.trim()) {
    return { success: false, error: 'Please enter your administrator email address.' };
  }

  const cleanEmail = email.trim().toLowerCase();

  if (!supabase) {
    return { success: false, error: 'Database service unavailable.' };
  }

  // 1. Verify admin exists in database
  const { data: adminRecord, error: dbErr } = await supabase
    .from('admin_scopes')
    .select(ADMIN_SCOPE_FIELDS)
    .ilike('email', cleanEmail)
    .maybeSingle();

  if (dbErr) {
    console.error('[Admin Request Access OTP DB Error]:', dbErr);
    return { success: false, error: 'Database query error during administrator verification.' };
  }

  if (!adminRecord) {
    return {
      success: false,
      error: 'No administrator account found with that email address. Contact the Super Administrator.'
    };
  }

  if (adminRecord.is_active === false) {
    return {
      success: false,
      error: 'Account Suspended: Your administrative privileges have been revoked or deactivated. Contact the Super Administrator.'
    };
  }

  // Platform Scoping Check
  const isSuper = isSuperAdminScope(adminRecord);
  const role = (adminRecord.role || '').toLowerCase();
  const scope = (adminRecord.scope || '').toLowerCase();

  let isAllowed = isSuper;
  if (!isAllowed) {
    if (targetPlatform === 'website' || targetPlatform === 'main_website' || targetPlatform === 'cms') {
      isAllowed = scope === 'main_website' || scope === 'website' || scope === 'cms' || scope === 'all' || role === 'website_admin' || role === 'cms_admin' || role === 'admin';
    } else if (targetPlatform === 'portal' || targetPlatform === 'student_portal') {
      isAllowed = scope === 'student_portal' || scope === 'portal' || scope === 'electoral_admin' || scope === 'electra_admin' || scope === 'electra' || scope === 'all' || role === 'portal_admin' || role === 'electoral_admin' || role === 'isec_admin' || role === 'course_adviser' || role === 'hod' || role === 'dean' || role === 'admin';
    } else {
      isAllowed = true;
    }
  }

  if (!isAllowed) {
    return {
      success: false,
      error: `Access Denied: Your account holds the '${adminRecord.scope || adminRecord.role}' scope and is not authorized to access the ${targetPlatform} administration console.`
    };
  }

  // Rate limiting check removed per operational requirements so administrators can receive codes reliably without lockout.
  const adminReg = getAdminOtpRegNumber(adminRecord.id);
  const legacyReg = `ADMIN-${adminRecord.id}`.slice(0, 30);

  // Invalidate old expired challenges (> 15 minutes)
  try {
    const expiredCutoff = new Date(Date.now() - OTP_EXPIRY_MINUTES * 60 * 1000).toISOString();
    await supabase
      .from('otp_verifications')
      .update({ is_used: true })
      .or(`destination_full.ilike.${cleanEmail},registration_number.ilike.${adminReg},registration_number.ilike.${legacyReg},registration_number.ilike.${cleanEmail}`)
      .lt('created_at', expiredCutoff);
  } catch (_) {}

  // Generate 6-digit OTP
  const randomBytes = crypto.randomBytes(3);
  const otpCode = ((randomBytes.readUIntBE(0, 3) % 900000) + 100000).toString();
  const otpHash = hashOtpServer(otpCode);
  const expiresAt = new Date(Date.now() + OTP_EXPIRY_MINUTES * 60 * 1000).toISOString();

  // Store in otp_verifications with registration_number fitting VARCHAR(30)
  await supabase.from('otp_verifications').insert([{
    registration_number: adminReg,
    channel: 'email',
    destination: maskEmail(cleanEmail),
    destination_full: cleanEmail,
    otp_hash: otpHash,
    expires_at: expiresAt,
    attempts: 0,
    max_attempts: 15,
    is_used: false,
    ip_address: JSON.stringify({ purpose: 'ADMIN_ACCESS_OTP', clientIp: ipAddress, adminId: adminRecord.id, platform: targetPlatform }),
    created_at: new Date().toISOString()
  }]);

  // Dispatch email via Resend
  const adminName = adminRecord.full_name || 'Administrator';
  const roleTitle = adminRecord.role || 'Admin Officer';

  try {
    await dispatchEmail({
      type: 'admin_otp',
      to: cleanEmail,
      code: otpCode,
      adminName,
      roleTitle,
      scope: adminRecord.scope || 'main_website',
      expiryMinutes: OTP_EXPIRY_MINUTES
    });
  } catch (emailErr) {
    console.error('[Admin Access OTP Email Error]:', emailErr);
  }

  return {
    success: true,
    maskedEmail: maskEmail(cleanEmail),
    expiresAt
  };
}

/**
 * Validates the 6-digit verification code and establishes a live 1-hour admin session.
 * If the code is correct, returns the signed session token and permissions.
 * If the code is incorrect, decrements remaining attempts and returns an informative error.
 */
export async function handleAdminVerifyAccessOtp({ email, otp, targetPlatform = 'website' }) {
  if (!email || !otp) {
    return { success: false, error: 'Email and verification code are required.' };
  }

  const cleanEmail = email.trim().toLowerCase();
  const cleanOtp = String(otp || '').replace(/\D/g, '').trim();

  if (!cleanOtp || cleanOtp.length !== 6) {
    return { success: false, error: 'Please enter a valid 6-digit verification code.' };
  }

  if (!supabase) {
    return { success: false, error: 'Database service unavailable.' };
  }

  // 1. Fetch live admin record
  const { data: adminRecord, error: adminErr } = await supabase
    .from('admin_scopes')
    .select(ADMIN_SCOPE_FIELDS)
    .ilike('email', cleanEmail)
    .maybeSingle();

  if (adminErr || !adminRecord) {
    return { success: false, error: 'No administrator account found with that email address. Contact the Super Administrator.' };
  }

  if (adminRecord.is_active === false) {
    return { success: false, error: 'Account Suspended: Your administrative privileges have been revoked or deactivated.' };
  }

  // 2. Prepare candidate match format (salted SHA-256)
  const candidateSalted = hashOtpServer(cleanOtp).toLowerCase();

  const nowIso = new Date().toISOString();
  const nowMs = Date.now();

  const adminReg = getAdminOtpRegNumber(adminRecord.id);
  const legacyReg = `ADMIN-${adminRecord.id}`.slice(0, 30);

  // 3. Query recent verification records for this admin
  const { data: challenges, error: challengeErr } = await supabase
    .from('otp_verifications')
    .select('id, registration_number, destination_full, otp_hash, is_used, verified_at, expires_at, created_at, attempts, max_attempts')
    .or(`destination_full.ilike.${cleanEmail},registration_number.ilike.${adminReg},registration_number.ilike.${legacyReg},registration_number.ilike.${cleanEmail}`)
    .order('created_at', { ascending: false })
    .limit(50);

  if (challengeErr) {
    console.error('[Admin Verify Access OTP Query Error]:', challengeErr);
    return { success: false, error: 'Database query error while verifying code.' };
  }

  const challengeList = challenges || [];

  const isMatch = (r) => {
    const storedHash = (r.otp_hash || '').trim().toLowerCase();
    return timingSafeEqualStr(storedHash, candidateSalted);
  };

  const isRecentChallenge = (r) => {
    if (!r) return false;
    const expiryMs = r.expires_at ? new Date(r.expires_at).getTime() : 0;
    const createdMs = r.created_at ? new Date(r.created_at).getTime() : 0;
    if (expiryMs > 0 && nowMs > expiryMs + 15 * 60 * 1000) return false;
    if (createdMs > 0 && nowMs - createdMs > 60 * 60 * 1000) return false;
    return true;
  };

  const matchedRecord = challengeList.find(isMatch);

  if (!matchedRecord) {
    // Code did NOT match: Find active challenge and decrement attempts
    const activeChallenge = challengeList.find(r => !r.verified_at && !r.is_used && isRecentChallenge(r));
    if (activeChallenge) {
      const newAttempts = (activeChallenge.attempts || 0) + 1;
      const maxAtt = activeChallenge.max_attempts || 15;
      await supabase
        .from('otp_verifications')
        .update({
          attempts: newAttempts,
          is_used: newAttempts >= maxAtt
        })
        .eq('id', activeChallenge.id);

      const remaining = Math.max(0, maxAtt - newAttempts);
      if (remaining > 0) {
        return { success: false, error: `Invalid verification code. ${remaining} attempt(s) remaining.` };
      } else {
        return { success: false, error: 'Too many incorrect attempts on this code. Please request a new verification code.' };
      }
    }

    return { success: false, error: 'Invalid or expired verification code. Please check your email or request a new code.' };
  }

  // Check if code was already used
  if (matchedRecord.verified_at) {
    return { success: false, error: 'This verification code has already been used. Please request a new code.' };
  }

  // Check max attempts
  if ((matchedRecord.attempts || 0) >= (matchedRecord.max_attempts || 15)) {
    return { success: false, error: 'Too many incorrect attempts on this code. Please request a new verification code.' };
  }

  // Check expiration (15 min standard + 10 min clock skew grace period)
  const expiryTime = matchedRecord.expires_at ? new Date(matchedRecord.expires_at).getTime() : 0;
  const isExpired = expiryTime > 0 && (nowMs > expiryTime + 10 * 60 * 1000);
  if (isExpired) {
    return { success: false, error: 'This verification code has expired. Please request a new code.' };
  }

  // Mark matched OTP as verified and used
  await supabase
    .from('otp_verifications')
    .update({ is_used: true, verified_at: nowIso })
    .eq('id', matchedRecord.id);

  // Invalidate any other unverified challenges for this admin
  try {
    await supabase
      .from('otp_verifications')
      .update({ is_used: true })
      .or(`destination_full.ilike.${cleanEmail},registration_number.ilike.${adminReg},registration_number.ilike.${legacyReg},registration_number.ilike.${cleanEmail}`)
      .is('verified_at', null);
  } catch (_) {}

  // Update last_login_at in database
  await supabase
    .from('admin_scopes')
    .update({ last_login_at: nowIso, updated_at: nowIso })
    .eq('id', adminRecord.id);

  // Sign 1-hour session token with authoritative database permissions
  const isSuper = isSuperAdminScope(adminRecord);
  const { token, expiresAt } = signAdminToken(adminRecord, ONE_HOUR_MS);

  const sessionData = {
    token,
    user_id: adminRecord.user_id || adminRecord.id,
    id: adminRecord.id,
    email: adminRecord.email,
    full_name: adminRecord.full_name,
    name: adminRecord.full_name,
    scope: adminRecord.scope,
    role: adminRecord.role,
    assigned_level: adminRecord.assigned_level || 'all',
    permissions: adminRecord.permissions || [],
    is_super_admin: isSuper,
    logged_in_at: nowIso,
    expires_at: expiresAt
  };

  return {
    success: true,
    session: sessionData,
    admin: sessionData,
    token
  };
}

// =============================================================================
// 4. SUPER ADMIN USER MANAGEMENT (Add, List, Suspend, Reactivate, Delete)
// =============================================================================

/**
 * Ensures requesting user is an authorized Super Administrator.
 * Evaluates cryptographically signed session tokens and live database admin_scopes records.
 */
export async function requireSuperAdmin(token, _requesterEmail = null) {
  // Strictly require a cryptographically signed and unexpired admin session token
  if (!token || typeof token !== 'string' || !token.includes('.')) {
    return { authorized: false, error: 'Unauthorized: Valid Super Administrator session token required.' };
  }

  const verified = verifyAdminToken(token);
  if (!verified || !isSuperAdminScope(verified)) {
    return { authorized: false, error: 'Unauthorized: Super Administrator privileges required.' };
  }

  // Re-verify active status and privileges against live database admin_scopes
  if (supabase && (verified.sub || verified.email)) {
    try {
      let query = supabase.from('admin_scopes').select(ADMIN_SCOPE_FIELDS);
      if (verified.sub) {
        query = query.eq('id', verified.sub);
      } else {
        query = query.ilike('email', String(verified.email).trim());
      }
      const { data: dbAdmin, error } = await query.maybeSingle();
      if (error || !dbAdmin || dbAdmin.is_active === false || !isSuperAdminScope(dbAdmin)) {
        return { authorized: false, error: 'Unauthorized: Super Administrator account is inactive or revoked.' };
      }
      return { authorized: true, requester: dbAdmin };
    } catch (_) {
      return { authorized: false, error: 'Unauthorized: Could not verify administrator status.' };
    }
  }

  return { authorized: true, requester: verified };
}

/**
 * List all administrators from `admin_scopes`.
 */
export async function handleGetAdminUsers({ token, requesterEmail = null }) {
  const authCheck = await requireSuperAdmin(token, requesterEmail);
  if (!authCheck.authorized) {
    return { success: false, error: authCheck.error };
  }

  if (!supabase) {
    return { success: false, error: 'Database connection offline.' };
  }

  const { data, error } = await supabase
    .from('admin_scopes')
    .select('id, user_id, email, full_name, scope, role, permissions, is_active, assigned_level, last_login_at, created_at, updated_at')
    .order('created_at', { ascending: false });

  if (error) {
    return { success: false, error: `Failed to fetch administrators: ${error.message}` };
  }

  return { success: true, admins: data || [] };
}

/**
 * Creates a new administrator in `admin_scopes` and dispatches official welcome email via Resend.
 */
export async function handleCreateAdminUser({
  token,
  requesterEmail = null,
  email,
  fullName,
  role = 'website_admin',
  scope = 'main_website',
  assignedLevel = 'all',
  permissions = [],
  initialPassword = '',
  password = '',
  originUrl = 'https://nacosfuto.com.ng/admin'
}) {
  const authCheck = await requireSuperAdmin(token, requesterEmail);
  if (!authCheck.authorized) {
    return { success: false, error: authCheck.error };
  }

  if (!email || !fullName) {
    return { success: false, error: 'Full name and email address are required.' };
  }

  const plainPassword = String(initialPassword || password || '').trim();
  if (!plainPassword || plainPassword.length < 6) {
    return { success: false, error: 'Initial administrator password is required (minimum 6 characters).' };
  }

  const cleanEmail = email.trim().toLowerCase();
  const cleanName = fullName.trim();
  const cleanLevel = String(assignedLevel || 'all').toLowerCase().replace(' level', '');

  if (!supabase) {
    return { success: false, error: 'Database offline.' };
  }

  // 1. Check if email already exists
  const { data: existing } = await supabase
    .from('admin_scopes')
    .select('id, email')
    .ilike('email', cleanEmail)
    .maybeSingle();

  if (existing) {
    return { success: false, error: `An administrator account with email ${cleanEmail} already exists.` };
  }

  // 2. Generate secure PBKDF2 password hash from designated initial password
  const initialPasswordHash = hashPasswordServer(plainPassword);
  const adminId = `admin-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
  const nowIso = new Date().toISOString();

  const newAdminRow = {
    id: adminId,
    user_id: null,
    email: cleanEmail,
    full_name: cleanName,
    password_hash: initialPasswordHash,
    scope: scope || (role === 'super_admin' ? 'super_admin' : 'main_website'),
    role: role || 'website_admin',
    assigned_level: cleanLevel,
    permissions: Array.isArray(permissions) && permissions.length > 0
      ? permissions
      : ['main_website.view', 'student_portal.students'],
    is_active: true,
    created_at: nowIso,
    updated_at: nowIso
  };

  // 3. Persist to Supabase admin_scopes
  const { error: insertErr } = await supabase
    .from('admin_scopes')
    .insert([newAdminRow]);

  if (insertErr) {
    console.error('[Admin Creation DB Error]:', insertErr);
    return { success: false, error: `Database insertion failed: ${insertErr.message}` };
  }

  // 4. Resolve official login destination URL dynamically based on scope and current domain
  const derivedUrls = resolveAppUrlsForOrigin(originUrl || process.env.PUBLIC_SITE_URL || 'https://nacosfuto.com.ng');
  let loginUrl = derivedUrls.websiteAdmin || originUrl;
  if (scope === 'student_portal' || role === 'portal_admin' || role === 'course_adviser') {
    loginUrl = derivedUrls.portalAdmin;
  } else if (scope === 'electoral_admin' || role === 'electoral_admin') {
    loginUrl = derivedUrls.electraAdmin;
  } else if (scope === 'upskill_admin' || role === 'upskill_admin') {
    loginUrl = derivedUrls.upskillAdmin;
  } else if (scope === 'main_website' || role === 'website_admin' || role === 'super_admin') {
    loginUrl = derivedUrls.websiteAdmin;
  }

  // 5. Dispatch official invitation / assignment email via Resend
  let emailDispatched = false;
  try {
    const emailResult = await dispatchEmail({
      type: 'admin_assignment',
      to: cleanEmail,
      admin: {
        fullName: cleanName,
        email: cleanEmail,
        scope: newAdminRow.scope,
        role: newAdminRow.role,
        assignedLevel: cleanLevel,
        initialPassword: plainPassword,
        portalAdminUrl: loginUrl,
        assignedAt: nowIso
      }
    });
    emailDispatched = emailResult.success;
  } catch (emailErr) {
    console.warn('[Admin Welcome Email Warning]:', emailErr.message);
  }

  return {
    success: true,
    admin: newAdminRow,
    emailDispatched,
    message: `Administrator ${cleanName} (${cleanEmail}) added successfully.${emailDispatched ? ' Welcome email sent!' : ' (Email pending delivery)'}`
  };
}

/**
 * Suspends or Reactivates an administrator in the database.
 */
export async function handleUpdateAdminStatus({ token, requesterEmail = null, adminId, isActive }) {
  const authCheck = await requireSuperAdmin(token, requesterEmail);
  if (!authCheck.authorized) {
    return { success: false, error: authCheck.error };
  }

  if (!adminId) {
    return { success: false, error: 'Administrator ID is required.' };
  }

  if (!supabase) {
    return { success: false, error: 'Database service offline.' };
  }

  // Safeguard: Cannot suspend self
  if (authCheck.requester.sub === adminId || authCheck.requester.id === adminId) {
    return { success: false, error: 'Safeguard: You cannot suspend your own administrative account.' };
  }

  const { error } = await supabase
    .from('admin_scopes')
    .update({
      is_active: Boolean(isActive),
      updated_at: new Date().toISOString()
    })
    .eq('id', adminId);

  if (error) {
    return { success: false, error: `Failed to update admin status: ${error.message}` };
  }

  return {
    success: true,
    message: `Administrator status changed to ${isActive ? 'Active' : 'Suspended'}.`
  };
}

/**
 * Updates administrator permissions, role, scope, or assigned level in admin_scopes.
 * Strictly enforces Super Administrator authorization.
 */
export async function handleUpdateAdminPermissions({
  token,
  requesterEmail = null,
  adminId,
  permissions = [],
  role = null,
  scope = null,
  assignedLevel = null
}) {
  const authCheck = await requireSuperAdmin(token, requesterEmail);
  if (!authCheck.authorized) {
    return { success: false, error: authCheck.error };
  }

  if (!adminId) {
    return { success: false, error: 'Administrator ID is required.' };
  }

  if (!supabase) {
    return { success: false, error: 'Database service offline.' };
  }

  // Fetch current admin record
  const { data: targetAdmin, error: fetchErr } = await supabase
    .from('admin_scopes')
    .select('id, email, full_name, role, scope, permissions')
    .eq('id', adminId)
    .maybeSingle();

  if (fetchErr || !targetAdmin) {
    return { success: false, error: 'Administrator not found in database.' };
  }

  // Safeguard: Cannot demote the last super admin
  if (isSuperAdminScope(targetAdmin) && (!isSuperAdminScope({ role, scope, permissions }))) {
    const { count } = await supabase
      .from('admin_scopes')
      .select('id', { count: 'exact', head: true })
      .eq('is_active', true)
      .or('scope.eq.super_admin,role.eq.super_admin,scope.eq.all');

    if (count <= 1) {
      return { success: false, error: 'Safeguard: Cannot remove Super Administrator privileges from the only active Super Admin.' };
    }
  }

  const updateData = {
    permissions: Array.isArray(permissions) ? permissions : [],
    updated_at: new Date().toISOString()
  };

  if (role) updateData.role = role;
  if (scope) updateData.scope = scope;
  if (assignedLevel) updateData.assigned_level = assignedLevel;

  const { error: updateErr } = await supabase
    .from('admin_scopes')
    .update(updateData)
    .eq('id', adminId);

  if (updateErr) {
    return { success: false, error: `Failed to update permissions: ${updateErr.message}` };
  }

  return {
    success: true,
    message: `Permissions updated for ${targetAdmin.full_name || targetAdmin.email}.`,
    permissions: updateData.permissions
  };
}

/**
 * Permanently deletes an administrator account from `admin_scopes`.
 * Strict Safeguards:
 * - Requester must be Super Administrator.
 * - Requester cannot delete their own account.
 * - Cannot delete the last active Super Administrator.
 * - Does NOT delete operational election records, ballots, or shared data.
 */
export async function handleDeleteAdminUser({ token, requesterEmail = null, adminId }) {
  const authCheck = await requireSuperAdmin(token, requesterEmail);
  if (!authCheck.authorized) {
    return { success: false, error: authCheck.error };
  }

  if (!adminId) {
    return { success: false, error: 'Target Administrator ID is required.' };
  }

  if (!supabase) {
    return { success: false, error: 'Database service offline.' };
  }

  // 1. Fetch target administrator
  const { data: targetAdmin, error: findErr } = await supabase
    .from('admin_scopes')
    .select(ADMIN_SCOPE_FIELDS)
    .eq('id', adminId)
    .maybeSingle();

  if (findErr || !targetAdmin) {
    return { success: false, error: 'Target administrator not found in database.' };
  }

  // 2. Safeguard: Cannot delete self
  if (authCheck.requester.sub === adminId || authCheck.requester.id === adminId || authCheck.requester.email === targetAdmin.email) {
    return {
      success: false,
      error: 'Security Safeguard: You cannot delete your own account while logged in.'
    };
  }

  // 3. Safeguard: Prevent deleting the last Super Administrator
  if (targetAdmin.scope === 'super_admin' || targetAdmin.role === 'super_admin') {
    const { count } = await supabase
      .from('admin_scopes')
      .select('id', { count: 'exact', head: true })
      .or('scope.eq.super_admin,role.eq.super_admin')
      .eq('is_active', true);

    if (count <= 1) {
      return {
        success: false,
        error: 'Critical Safeguard: Cannot delete the last active Super Administrator on the platform.'
      };
    }
  }

  // 4. Delete the administrator from admin_scopes
  const { error: deleteErr } = await supabase
    .from('admin_scopes')
    .delete()
    .eq('id', adminId);

  if (deleteErr) {
    return { success: false, error: `Failed to delete administrator: ${deleteErr.message}` };
  }

  return {
    success: true,
    message: `Administrator ${targetAdmin.full_name} (${targetAdmin.email}) has been permanently deleted.`
  };
}

/**
 * Resends the official assignment / invitation email to an administrator.
 */
export async function handleResendAdminInvite({ token, requesterEmail = null, adminId, originUrl = 'https://nacosfuto.com.ng/admin' }) {
  const authCheck = await requireSuperAdmin(token, requesterEmail);
  if (!authCheck.authorized) {
    return { success: false, error: authCheck.error };
  }

  if (!adminId || !supabase) {
    return { success: false, error: 'Admin ID required.' };
  }

  const { data: admin } = await supabase
    .from('admin_scopes')
    .select(ADMIN_SCOPE_FIELDS)
    .eq('id', adminId)
    .maybeSingle();

  if (!admin) {
    return { success: false, error: 'Administrator not found.' };
  }

  const derivedUrls = resolveAppUrlsForOrigin(originUrl || process.env.PUBLIC_SITE_URL || 'https://nacosfuto.com.ng');
  let loginUrl = derivedUrls.websiteAdmin || originUrl;
  if (admin.scope === 'student_portal' || admin.role === 'portal_admin' || admin.role === 'course_adviser') {
    loginUrl = derivedUrls.portalAdmin;
  } else if (admin.scope === 'electoral_admin' || admin.role === 'electoral_admin') {
    loginUrl = derivedUrls.electraAdmin;
  } else if (admin.scope === 'upskill_admin' || admin.role === 'upskill_admin') {
    loginUrl = derivedUrls.upskillAdmin;
  } else if (admin.scope === 'main_website' || admin.role === 'website_admin' || admin.role === 'super_admin') {
    loginUrl = derivedUrls.websiteAdmin;
  }

  const result = await dispatchEmail({
    type: 'admin_assignment',
    to: admin.email,
    admin: {
      fullName: admin.full_name,
      email: admin.email,
      scope: admin.scope,
      role: admin.role,
      assignedLevel: admin.assigned_level || 'all',
      portalAdminUrl: loginUrl,
      assignedAt: new Date().toISOString()
    }
  });

  if (!result.success) {
    return { success: false, error: result.error || 'Failed to dispatch email via Resend.' };
  }

  return { success: true, message: `Invitation email resent to ${admin.email}.` };
}

// =============================================================================
// 7. AUTHORITATIVE ELECTION DELETION AND CASCADE CLEANUP
// =============================================================================

/**
 * Permanently deletes an election instance and all associated election-specific data:
 * electra_votes, electra_election_results, electra_accreditations,
 * electra_candidates, electra_positions, electra_news, and electra_elections.
 *
 * Guarantees:
 * - Authorizes requesting admin session token (admin or super_admin).
 * - Scoped strictly to the target election_id / academic session.
 * - Leaves general student data (verified_students, profiles, portal users) untouched.
 * - Leaves other election years untouched.
 * - Invokes PostgreSQL RPC delete_election_year_cascade or atomic server cascade.
 * - Identifies and removes election-specific uploaded candidate assets.
 */
export async function handleAdminDeleteElection({ token, electionId, sessionName }) {
  if (!token) {
    return { success: false, error: 'Unauthorized: Admin authentication token is required.' };
  }

  const admin = verifyAdminToken(token);
  if (!admin) {
    return { success: false, error: 'Unauthorized: Admin session expired or invalid. Please log in again.' };
  }
  const scope = String(admin.scope || '').toLowerCase();
  const role = String(admin.role || '').toLowerCase();
  const canDeleteElection = isSuperAdminScope(admin) || ['electoral_admin', 'electra_admin', 'electra'].includes(scope) || ['electoral_admin', 'electra_admin'].includes(role);
  if (!canDeleteElection) {
    return { success: false, error: 'Unauthorized: Electoral Admin or Super Admin privileges required.' };
  }

  if (!electionId || typeof electionId !== 'string' || !electionId.trim()) {
    return { success: false, error: 'Target electionId is required for deletion.' };
  }

  const cleanElectionId = electionId.trim();
  const cleanSession = sessionName ? String(sessionName).trim() : null;

  if (cleanElectionId.toLowerCase() === 'all' || cleanElectionId === '*') {
    return { success: false, error: 'Invalid operation: Bulk deletion of all elections is forbidden.' };
  }

  let dbStats = null;
  let candidateStorageKeys = [];

  // 1. Retrieve candidate storage keys for this election to clean up assets in object storage
  if (supabase) {
    try {
      const { data: candidates } = await supabase
        .from('electra_candidates')
        .select('id, manifesto_storage_key')
        .eq('election_id', cleanElectionId);

      if (Array.isArray(candidates)) {
        candidateStorageKeys = candidates
          .map(c => c.manifesto_storage_key)
          .filter(Boolean);
      }
    } catch (e) {
      console.warn('[Admin Electra API] Failed to query candidates for storage keys:', e.message);
    }
  }

  // 2. Execute database deletion via RPC or sequential transaction
  if (supabase) {
    try {
      const { data: rpcData, error: rpcError } = await supabase
        .rpc('delete_election_year_cascade', {
          p_election_id: cleanElectionId,
          p_session: cleanSession || ''
        });

      if (!rpcError && rpcData) {
        dbStats = rpcData;
      } else {
        if (rpcError) {
          console.warn('[Admin Electra API] RPC delete_election_year_cascade notice, falling back to direct cascade:', rpcError.message);
        }
        // Sequential series deletion in strict foreign-key dependency order
        const { error: vErr } = await supabase.from('electra_votes').delete().eq('election_id', cleanElectionId);
        if (vErr) throw new Error(`Failed to delete votes: ${vErr.message}`);

        const { error: rErr } = await supabase.from('electra_election_results').delete().eq('election_id', cleanElectionId);
        if (rErr) throw new Error(`Failed to delete election results: ${rErr.message}`);

        const { error: aErr } = await supabase.from('electra_accreditations').delete().eq('election_id', cleanElectionId);
        if (aErr) throw new Error(`Failed to delete accreditations: ${aErr.message}`);

        const { error: cErr } = await supabase.from('electra_candidates').delete().eq('election_id', cleanElectionId);
        if (cErr) throw new Error(`Failed to delete candidates: ${cErr.message}`);

        const { error: pErr } = await supabase.from('electra_positions').delete().eq('election_id', cleanElectionId);
        if (pErr) throw new Error(`Failed to delete positions: ${pErr.message}`);

        const { error: nErr } = await supabase.from('electra_news').delete().eq('election_id', cleanElectionId);
        if (nErr) throw new Error(`Failed to delete election news: ${nErr.message}`);

        const { error: elErr } = await supabase.from('electra_elections').delete().eq('id', cleanElectionId);
        if (elErr) throw new Error(`Failed to delete election record: ${elErr.message}`);

        // If session was specified, also clean up any duplicate or orphan record matching that exact session
        if (cleanSession) {
          try {
            await supabase.from('electra_elections').delete().eq('session', cleanSession);
          } catch (_) {}
        }

        dbStats = {
          success: true,
          election_ids_deleted: [cleanElectionId],
          elections_deleted: 1,
          fallback_mode: true
        };
      }
    } catch (dbErr) {
      console.error('[Admin Electra API] Database deletion error:', dbErr);
      return {
        success: false,
        error: `Failed to delete election records from database: ${dbErr.message}`
      };
    }
  }

  // 3. Clean up storage assets (Backblaze B2 candidate manifestos)
  const storageCleanup = { total: candidateStorageKeys.length, deleted: 0, failed: 0 };
  if (candidateStorageKeys.length > 0) {
    try {
      const { storageService } = await import('../storageService.js');
      for (const key of candidateStorageKeys) {
        try {
          const res = await storageService.delete(key);
          if (res?.success) storageCleanup.deleted++;
          else storageCleanup.failed++;
        } catch (_) {
          storageCleanup.failed++;
        }
      }
    } catch (storageErr) {
      console.warn('[Admin Electra API] Storage asset cleanup warning:', storageErr.message);
    }
  }

  return {
    success: true,
    electionId: cleanElectionId,
    sessionName: cleanSession,
    dbStats,
    storageCleanup,
    message: `Election ${cleanSession || cleanElectionId} and all associated records permanently purged.`
  };
}

