/**
 * @file emailDispatcher.js
 * Centralized Production Email Service for NACOS FUTO
 * 
 * Powered by official Resend SDK as primary transactional email delivery layer.
 * Includes domain-based sender configuration, branded NACOS templates,
 * server-side error handling, rate limiting, and structured logging.
 * 
 * SECRECY GUARANTEE:
 * This module is STRICTLY server-side. RESEND_API_KEY and credentials
 * are never bundled into client-side code or exposed to browsers.
 */

import { Resend } from 'resend';
import {
  renderVerificationEmail,
  renderPasswordResetEmail,
  renderPaymentConfirmationEmail,
  renderPaymentSuccessEmail,
  renderPaymentFailedEmail,
  renderPaymentReversedEmail,
  formatPaymentCategoryName,
  renderRecoveryNotificationEmail,
  renderAdminAssignmentEmail,
  renderAdminSecurityCodeEmail,
  renderContactEnquiryEmail,
  renderHackathonRegistrationEmail,
  renderHackathonConfirmationEmail
} from './emailTemplates.js';

let cachedResendInstance = null;
let cachedResendKey = '';
let nodemailerModule = null;

/**
 * Validate standard email format (supports "email@domain.com" and "Name <email@domain.com>")
 */
export function isValidEmail(email) {
  if (!email || typeof email !== 'string') return false;
  const match = email.match(/<([^>]+)>/);
  const target = (match ? match[1] : email).trim();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(target);
}

/**
 * Mask email address for privacy and safe server logging
 * Example: 'chidera.okoro@futo.edu.ng' -> 'c***o@futo.edu.ng'
 */
function maskEmailForLogs(email) {
  if (!email || typeof email !== 'string') return 'unknown';
  const parts = email.split('@');
  if (parts.length !== 2) return '***';
  const [user, domain] = parts;
  if (user.length <= 2) return `${user.charAt(0)}*@${domain}`;
  return `${user.charAt(0)}***${user.charAt(user.length - 1)}@${domain}`;
}

/**
 * Parses and resolves email configuration from server environment variables
 */
export function getEmailConfig(overrideEnv = {}) {
  const env = { ...process.env, ...overrideEnv };

  // Resend Credentials (PRIMARY PRODUCTION LAYER)
  const resendApiKey = (env.RESEND_API_KEY || '').trim();
  const resendFromName = (env.RESEND_FROM_NAME || 'NACOS FUTO').trim();
  
  // Resolve Sender Email (Domain-based source of truth)
  let resendFromEmail = (env.RESEND_FROM_EMAIL || '').trim();
  
  // Support backwards-compatible env variable names if RESEND_FROM_EMAIL is not yet set
  if (!resendFromEmail && env.RESEND_FROM) {
    const fromMatch = env.RESEND_FROM.match(/<([^>]+)>/);
    resendFromEmail = fromMatch ? fromMatch[1].trim() : env.RESEND_FROM.trim();
  }
  if (!resendFromEmail && env.EMAIL_FROM) {
    const fromMatch = env.EMAIL_FROM.match(/<([^>]+)>/);
    resendFromEmail = fromMatch ? fromMatch[1].trim() : env.EMAIL_FROM.trim();
  }

  // Fallback sender if not specified (e.g. testing domain)
  if (!resendFromEmail) {
    resendFromEmail = 'onboarding@resend.dev';
  }

  // Reply-To Address (Separate support / contact mailbox)
  const resendReplyTo = (env.RESEND_REPLY_TO || env.REPLY_TO_EMAIL || env.REPLY_TO || 'hello@nacosfuto.com.ng').trim();
  const isReplyToValid = Boolean(resendReplyTo && isValidEmail(resendReplyTo));

  // Format RFC 5322 "Display Name <email@domain.com>"
  const formattedResendFrom = resendFromEmail.includes('<') && resendFromEmail.includes('>')
    ? resendFromEmail
    : `"${resendFromName}" <${resendFromEmail}>`;

  // Secondary SMTP Credentials (for optional fallback)
  const smtpHost = env.SMTP_HOST || '';
  const smtpPort = parseInt(env.SMTP_PORT || '465', 10);
  const smtpSecure = env.SMTP_SECURE === 'true' || env.SMTP_SECURE === true || smtpPort === 465;
  const smtpUser = env.SMTP_USER || '';
  const smtpPass = env.SMTP_PASS || '';
  const smtpFrom = env.SMTP_FROM || `"${resendFromName}" <${smtpUser || resendFromEmail}>`;

  const isResendConfigured = Boolean(resendApiKey && resendApiKey !== 're_your_resend_api_key_here');
  const isSmtpConfigured = Boolean(smtpHost && smtpUser && smtpPass);

  // Active Provider Selection
  let activeProvider = (env.EMAIL_PROVIDER || '').toLowerCase().trim();
  if (!activeProvider) {
    if (isResendConfigured) {
      activeProvider = 'resend';
    } else if (isSmtpConfigured) {
      activeProvider = 'smtp';
    } else {
      activeProvider = 'simulated';
    }
  }

  return {
    activeProvider,
    resend: {
      apiKey: resendApiKey,
      fromEmail: resendFromEmail,
      fromName: resendFromName,
      formattedFrom: formattedResendFrom,
      replyTo: resendReplyTo,
      isReplyToConfigured: isReplyToValid,
      isConfigured: isResendConfigured
    },
    smtp: {
      host: smtpHost,
      port: smtpPort,
      secure: smtpSecure,
      user: smtpUser,
      pass: smtpPass,
      from: smtpFrom,
      replyTo: resendReplyTo,
      isConfigured: isSmtpConfigured
    }
  };
}

/**
 * Returns a cached official Resend SDK client instance
 */
export function getResendClient(apiKey) {
  if (!apiKey) return null;
  if (cachedResendInstance && cachedResendKey === apiKey) {
    return cachedResendInstance;
  }
  cachedResendInstance = new Resend(apiKey);
  cachedResendKey = apiKey;
  return cachedResendInstance;
}

/**
 * Dynamically loads nodemailer for optional SMTP fallback
 */
async function getNodemailer() {
  if (nodemailerModule) return nodemailerModule;
  try {
    const mod = await import('nodemailer');
    nodemailerModule = mod.default || mod;
    return nodemailerModule;
  } catch (err) {
    try {
      const { createRequire } = await import('module');
      const require = createRequire(import.meta.url);
      nodemailerModule = require('nodemailer');
      return nodemailerModule;
    } catch (e) {
      throw new Error(`Nodemailer is not available: ${err.message}`);
    }
  }
}

/**
 * Server-Side In-Memory Rate Limiter & Abuse Prevention
 * Prevents repeated email requests and spamming to same recipient or from same IP.
 */
const rateLimitCache = new Map();
const MAX_RATE_LIMIT_ENTRIES = 5000;
const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const MAX_EMAILS_PER_WINDOW = 10;            // Max 10 emails per key in 15 mins
const MIN_COOLDOWN_MS = 15 * 1000;           // 15 seconds cooldown between consecutive sends

function pruneRateLimitCache(now) {
  if (rateLimitCache.size <= MAX_RATE_LIMIT_ENTRIES) return;
  for (const [k, v] of rateLimitCache.entries()) {
    if (!v.timestamps?.some(t => now - t < RATE_LIMIT_WINDOW_MS)) {
      rateLimitCache.delete(k);
    }
  }
}

function getRateLimitKeys({ email, ip }) {
  const keys = [];
  const cleanEmail = String(email || '').trim().toLowerCase();
  const cleanIp = String(ip || '').split(',')[0].trim();
  if (cleanEmail) keys.push(`email:${cleanEmail}`);
  if (cleanIp && cleanIp !== 'unknown') keys.push(`ip:${cleanIp}`);
  if (keys.length === 0) keys.push('ip:unknown');
  return keys;
}

export function checkServerEmailRateLimit({ email, ip }) {
  const now = Date.now();
  pruneRateLimitCache(now);
  for (const key of getRateLimitKeys({ email, ip })) {
    const record = rateLimitCache.get(key);
    if (!record) continue;
    const recent = (record.timestamps || []).filter(t => now - t < RATE_LIMIT_WINDOW_MS);
    record.timestamps = recent;

    if (record.lastRequestTime && now - record.lastRequestTime < MIN_COOLDOWN_MS) {
      const retryAfterSeconds = Math.max(Math.ceil((MIN_COOLDOWN_MS - (now - record.lastRequestTime)) / 1000), 1);
      return {
        allowed: false,
        retryAfterSeconds,
        error: `Please wait ${retryAfterSeconds}s before submitting another request.`
      };
    }

    if (recent.length >= MAX_EMAILS_PER_WINDOW) {
      const oldest = recent[0];
      const retryAfterSeconds = Math.max(Math.ceil((RATE_LIMIT_WINDOW_MS - (now - oldest)) / 1000), 1);
      return {
        allowed: false,
        retryAfterSeconds,
        error: `Rate limit exceeded. Please try again in ${Math.ceil(retryAfterSeconds / 60)} minute(s).`
      };
    }
  }
  return { allowed: true, retryAfterSeconds: 0 };
}

export function recordServerEmailRequest({ email, ip }) {
  const now = Date.now();
  pruneRateLimitCache(now);
  for (const key of getRateLimitKeys({ email, ip })) {
    const record = rateLimitCache.get(key) || { timestamps: [], lastRequestTime: 0 };
    record.lastRequestTime = now;
    record.timestamps = (record.timestamps || []).filter(t => now - t < RATE_LIMIT_WINDOW_MS);
    record.timestamps.push(now);
    rateLimitCache.set(key, record);
  }
}

/**
 * Distributed rate limiter backed by Supabase RPC `check_and_increment_rate_limit`
 * (from migration 20261220_id_card_settings_versioning_and_rate_limits.sql).
 * Gracefully falls back to the in-memory sliding-window limiter if the RPC is
 * not yet deployed or temporarily unreachable.
 */
export async function checkDistributedRateLimit({
  email,
  ip,
  supabaseClient,
  windowSeconds = 900,
  maxRequests = MAX_EMAILS_PER_WINDOW
}) {
  if (supabaseClient && typeof supabaseClient.rpc === 'function') {
    const keys = getRateLimitKeys({ email, ip });
    try {
      for (const key of keys) {
        const { data, error } = await supabaseClient.rpc('check_and_increment_rate_limit', {
          p_key: key,
          p_window_seconds: windowSeconds,
          p_max_requests: maxRequests
        });
        if (error) {
          // RPC not deployed or transient error: fall back cleanly to in-memory limiter
          return checkServerEmailRateLimit({ email, ip });
        }
        if (data && data.allowed === false) {
          const retryAfterSeconds = Number(data.retry_after_seconds) || 60;
          return {
            allowed: false,
            source: 'distributed',
            retryAfterSeconds,
            error: `Rate limit exceeded. Please try again in ${Math.ceil(retryAfterSeconds / 60)} minute(s).`
          };
        }
      }
      return { allowed: true, source: 'distributed', retryAfterSeconds: 0 };
    } catch {
      return checkServerEmailRateLimit({ email, ip });
    }
  }
  return checkServerEmailRateLimit({ email, ip });
}

/**
 * Send email via official Resend SDK
 */
async function sendViaResend(resendConfig, { to, subject, html, text, from, replyTo, tags }) {
  if (!resendConfig.isConfigured) {
    throw new Error('Resend is not configured (missing RESEND_API_KEY).');
  }

  const resend = getResendClient(resendConfig.apiKey);
  const sender = from || resendConfig.formattedFrom;
  const recipients = Array.isArray(to) ? to : [to];

  const payload = {
    from: sender,
    to: recipients,
    subject: subject || 'NACOS FUTO Notification',
    html: html || undefined,
    text: text || undefined
  };

  if (replyTo) {
    payload.replyTo = replyTo;
    payload.reply_to = replyTo; // Dual property compatibility
  }
  if (tags && Array.isArray(tags)) {
    payload.tags = tags
      .map(t => ({
        name: String(t.name || 'tag').toLowerCase().replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 50),
        value: String(t.value || '').toLowerCase().replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 50)
      }))
      .filter(t => Boolean(t.name && t.value));
  }

  const { data, error } = await resend.emails.send(payload);

  if (error) {
    throw new Error(error.message || `Resend API Error [${error.name || 'UNKNOWN'}]`);
  }

  return {
    success: true,
    provider: 'resend',
    id: data?.id || `resend_${Date.now()}`
  };
}

/**
 * Send email via Nodemailer SMTP (secondary fallback)
 */
async function sendViaSmtp(smtpConfig, { to, subject, html, text, from, replyTo }) {
  if (!smtpConfig.isConfigured) {
    throw new Error('SMTP is not fully configured.');
  }

  const nodemailer = await getNodemailer();
  const transporter = nodemailer.createTransport({
    host: smtpConfig.host,
    port: smtpConfig.port,
    secure: smtpConfig.secure,
    auth: { user: smtpConfig.user, pass: smtpConfig.pass },
    tls: { rejectUnauthorized: false },
    connectionTimeout: 8000
  });

  const info = await transporter.sendMail({
    from: from || smtpConfig.from,
    to: Array.isArray(to) ? to.join(', ') : to,
    replyTo: replyTo || smtpConfig.replyTo || undefined,
    subject,
    text: text || undefined,
    html: html || undefined
  });

  return {
    success: true,
    provider: 'smtp',
    id: info.messageId || `smtp_${Date.now()}`
  };
}

/**
 * Core Universal Server-Side Email Dispatcher
 * Dispatches via Resend as primary, supports optional SMTP fallback,
 * and provides simulated mode for local offline development.
 */
export async function sendEmail({ to, subject, html, text, from, replyTo, tags, emailType = 'transactional' }, overrideEnv = {}) {
  const config = getEmailConfig(overrideEnv);
  const targetEmail = Array.isArray(to) ? to.join(', ') : to;
  const maskedTarget = maskEmailForLogs(Array.isArray(to) ? to[0] : to);
  const timestamp = new Date().toISOString();

  // Resolve and validate Reply-To (separate from sender address)
  const effectiveReplyTo = (replyTo || config.resend.replyTo || '').trim();

  // 1. Primary Route: RESEND
  if (config.activeProvider === 'resend' || config.resend.isConfigured) {
    // Validate that Reply-To is configured and valid for production delivery
    if (!effectiveReplyTo) {
      console.error(`\x1b[31m[Email Config Error]\x1b[0m RESEND_REPLY_TO is not configured. Replies will have nowhere to go.`);
      return {
        success: false,
        error: 'Email delivery error: Reply-To address (RESEND_REPLY_TO) is not configured in server environment.',
        code: 'MISSING_REPLY_TO'
      };
    }
    if (!isValidEmail(effectiveReplyTo)) {
      console.error(`\x1b[31m[Email Config Error]\x1b[0m RESEND_REPLY_TO is invalid: "${effectiveReplyTo}"`);
      return {
        success: false,
        error: `Email delivery error: Reply-To address "${effectiveReplyTo}" is not a valid email address.`,
        code: 'INVALID_REPLY_TO'
      };
    }

    try {
      console.log(`\x1b[36m[Email Service: Resend]\x1b[0m Type: ${emailType} | To: ${maskedTarget} | From: ${from || config.resend.formattedFrom} | Reply-To: ${effectiveReplyTo} | At: ${timestamp}`);
      const result = await sendViaResend(config.resend, { to, subject, html, text, from, replyTo: effectiveReplyTo, tags });
      console.log(`\x1b[32m[Resend Success]\x1b[0m ID: ${result.id} | To: ${maskedTarget} | Reply-To: ${effectiveReplyTo}`);
      return {
        success: true,
        id: result.id,
        provider: 'resend',
        replyTo: effectiveReplyTo
      };
    } catch (resendErr) {
      console.error(`\x1b[31m[Resend Error]\x1b[0m Failed sending ${emailType} to ${maskedTarget}: ${resendErr.message}`);

      // Optional Fallback to SMTP if configured
      if (config.smtp.isConfigured) {
        console.warn('\x1b[33m[Email Fallback]\x1b[0m Attempting fallback to SMTP...');
        try {
          const smtpResult = await sendViaSmtp(config.smtp, { to, subject, html, text, from, replyTo: effectiveReplyTo });
          console.log(`\x1b[32m[SMTP Fallback Success]\x1b[0m ID: ${smtpResult.id}`);
          return {
            success: true,
            id: smtpResult.id,
            provider: 'smtp',
            replyTo: effectiveReplyTo,
            fallbackFrom: 'resend',
            resendError: resendErr.message
          };
        } catch (smtpErr) {
          console.error(`\x1b[31m[SMTP Fallback Error]\x1b[0m ${smtpErr.message}`);
        }
      }

      // Safe user-facing error response
      return {
        success: false,
        error: resendErr.message || 'Failed to deliver email through Resend.',
        code: 'RESEND_DELIVERY_FAILED'
      };
    }
  }

  // 2. Secondary Route: SMTP
  if (config.activeProvider === 'smtp' && config.smtp.isConfigured) {
    try {
      console.log(`\x1b[36m[Email Service: SMTP]\x1b[0m Type: ${emailType} | To: ${maskedTarget} | Reply-To: ${effectiveReplyTo || 'none'}`);
      const result = await sendViaSmtp(config.smtp, { to, subject, html, text, from, replyTo: effectiveReplyTo });
      return { success: true, id: result.id, provider: 'smtp', replyTo: effectiveReplyTo };
    } catch (smtpErr) {
      console.error(`\x1b[31m[SMTP Error]\x1b[0m ${smtpErr.message}`);
      return { success: false, error: smtpErr.message || 'SMTP delivery failed.', code: 'SMTP_FAILED' };
    }
  }

  // 3. Fallback Route: Development Mode Simulation
  const isProd = process.env.NODE_ENV === 'production' || process.env.VERCEL_ENV === 'production';
  if (isProd) {
    console.error('[Email Service] Production email service is not configured. Missing RESEND_API_KEY.');
    return {
      success: false,
      error: 'Email delivery service is currently not configured. Please contact the administrator.',
      code: 'EMAIL_SERVICE_NOT_CONFIGURED'
    };
  }

  console.warn('\x1b[33m[Email DEV Mode]\x1b[0m No RESEND_API_KEY detected. Simulating transactional email:');
  console.info(`\x1b[33m[Simulated To]\x1b[0m: ${maskedTarget}`);
  console.info(`\x1b[33m[From]\x1b[0m: ${config.resend.formattedFrom}`);
  console.info(`\x1b[33m[Reply-To]\x1b[0m: ${effectiveReplyTo || 'not configured'}`);
  console.info(`\x1b[33m[Subject]\x1b[0m: ${subject}`);

  return {
    success: true,
    provider: 'simulated',
    simulated: true,
    id: `sim_${Date.now()}`,
    replyTo: effectiveReplyTo,
    message: 'Email simulated in development mode (credentials not configured).'
  };
}

/**
 * High-Level Reusable Function: Send OTP Email
 */
export async function sendOTPEmail({ to, code, expiryMinutes = 15, studentName = 'Student', regNumber = '', replyTo }, overrideEnv = {}) {
  const template = renderVerificationEmail({ code, expiryMinutes, studentName, regNumber });
  return sendEmail({
    to,
    subject: template.subject,
    html: template.html,
    text: template.text,
    replyTo,
    emailType: 'otp_verification',
    tags: [{ name: 'category', value: 'otp_verification' }]
  }, overrideEnv);
}

/**
 * High-Level Reusable Function: Send Account Verification Email
 */
export async function sendAccountVerificationEmail({ to, code, expiryMinutes = 15, studentName = 'Student', regNumber = '', replyTo }, overrideEnv = {}) {
  return sendOTPEmail({ to, code, expiryMinutes, studentName, regNumber, replyTo }, overrideEnv);
}

/**
 * High-Level Reusable Function: Send Password Reset Email
 */
export async function sendPasswordResetEmail({ to, code, expiryMinutes = 10, studentName = 'Student', regNumber = '', replyTo }, overrideEnv = {}) {
  const template = renderPasswordResetEmail({ code, expiryMinutes, studentName, regNumber });
  return sendEmail({
    to,
    subject: template.subject,
    html: template.html,
    text: template.text,
    replyTo,
    emailType: 'password_reset',
    tags: [{ name: 'category', value: 'password_reset' }]
  }, overrideEnv);
}

/**
 * High-Level Reusable Function: Send Payment Success / Confirmation Email
 */
export async function sendPaymentSuccessEmail({
  to,
  customerName = 'Student',
  regNumber = '',
  reference,
  paymentType,
  amount,
  currency = 'NGN',
  paidAt = new Date().toISOString(),
  level = '',
  session = '2026/2027',
  isIdCardGenerated = false,
  portalUrl = '',
  replyTo
}, overrideEnv = {}) {
  const template = renderPaymentSuccessEmail({
    customerName,
    regNumber,
    reference,
    paymentType,
    amount,
    currency,
    paidAt,
    level,
    session,
    isIdCardGenerated,
    portalUrl
  });

  return sendEmail({
    to,
    subject: template.subject,
    html: template.html,
    text: template.text,
    replyTo,
    emailType: 'payment_receipt',
    tags: [
      { name: 'category', value: 'payment_receipt' },
      { name: 'payment_type', value: String(paymentType || 'custom').toLowerCase().replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 50) }
    ]
  }, overrideEnv);
}

/**
 * Backward-compatible payment confirmation receipt alias
 */
export async function sendPaymentConfirmationEmail(params, overrideEnv = {}) {
  return sendPaymentSuccessEmail(params, overrideEnv);
}

/**
 * High-Level Reusable Function: Send Payment Failed Email
 */
export async function sendPaymentFailedEmail({
  to,
  customerName = 'Student',
  regNumber = '',
  reference,
  paymentType,
  amount,
  currency = 'NGN',
  failedAt = new Date().toISOString(),
  failureReason = '',
  level = '',
  session = '2026/2027',
  portalUrl = '',
  replyTo
}, overrideEnv = {}) {
  const template = renderPaymentFailedEmail({
    customerName,
    regNumber,
    reference,
    paymentType,
    amount,
    currency,
    failedAt,
    failureReason,
    level,
    session,
    portalUrl
  });

  return sendEmail({
    to,
    subject: template.subject,
    html: template.html,
    text: template.text,
    replyTo,
    emailType: 'payment_failed',
    tags: [
      { name: 'category', value: 'payment_failed' },
      { name: 'payment_type', value: String(paymentType || 'custom').toLowerCase().replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 50) }
    ]
  }, overrideEnv);
}

/**
 * High-Level Reusable Function: Send Payment Reversal / Refund Email
 */
export async function sendPaymentReversedEmail({
  to,
  customerName = 'Student',
  regNumber = '',
  reference,
  paymentType,
  amount,
  currency = 'NGN',
  reversedAt = new Date().toISOString(),
  reversalReason = '',
  level = '',
  session = '2026/2027',
  portalUrl = '',
  replyTo
}, overrideEnv = {}) {
  const template = renderPaymentReversedEmail({
    customerName,
    regNumber,
    reference,
    paymentType,
    amount,
    currency,
    reversedAt,
    reversalReason,
    level,
    session,
    portalUrl
  });

  return sendEmail({
    to,
    subject: template.subject,
    html: template.html,
    text: template.text,
    replyTo,
    emailType: 'payment_reversed',
    tags: [
      { name: 'category', value: 'payment_reversed' },
      { name: 'payment_type', value: String(paymentType || 'custom').toLowerCase().replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 50) }
    ]
  }, overrideEnv);
}

/**
 * High-Level Reusable Function: Send Admin Recovery Notification
 */
export async function sendRecoveryNotificationEmail({ adminEmail, studentReg, studentName, replyTo }, overrideEnv = {}) {
  const template = renderRecoveryNotificationEmail({ adminEmail, studentReg, studentName });
  return sendEmail({
    to: adminEmail,
    subject: template.subject,
    html: template.html,
    text: template.text,
    replyTo,
    emailType: 'admin_notification',
    tags: [{ name: 'category', value: 'admin_notification' }]
  }, overrideEnv);
}

/**
 * High-Level Reusable Function: Send Admin Role & Scope Assignment Email
 */
export async function sendAdminAssignmentEmail({ to, fullName, scope, role, assignedLevel, initialPassword, portalAdminUrl, assignedAt, replyTo }, overrideEnv = {}) {
  const template = renderAdminAssignmentEmail({
    fullName,
    email: to,
    scope,
    role,
    assignedLevel,
    initialPassword,
    portalAdminUrl,
    assignedAt: assignedAt || new Date().toISOString()
  });

  return sendEmail({
    to,
    subject: template.subject,
    html: template.html,
    text: template.text,
    replyTo,
    emailType: 'admin_assignment',
    tags: [{ name: 'category', value: 'admin_assignment' }]
  }, overrideEnv);
}

/**
 * High-Level Reusable Function: Send Distinct Admin Security Clearance Code
 */
export async function sendAdminSecurityCodeEmail({ to, code, expiryMinutes = 15, adminName = 'Administrator', roleTitle = 'Portal Administrator', scope = 'student_portal', replyTo }, overrideEnv = {}) {
  const template = renderAdminSecurityCodeEmail({
    code,
    expiryMinutes,
    adminName,
    roleTitle,
    scope
  });

  return sendEmail({
    to,
    subject: template.subject,
    html: template.html,
    text: template.text,
    replyTo,
    emailType: 'admin_security_code',
    tags: [{ name: 'category', value: 'admin_security_code' }]
  }, overrideEnv);
}

/**
 * Universal Endpoint Handler Dispatcher
 * Consumes requests from /api/email/send
 */
export async function dispatchEmail(payload = {}, overrideEnv = {}) {
  const { to, subject, html, text, type, code, expiryMinutes, studentName, regNumber, payment, admin, replyTo } = payload;

  if (!to) {
    return { success: false, error: 'Recipient email address ("to") is required.' };
  }

  // If specific high-level type requested, use template renderer
  if (type === 'otp' || type === 'verification') {
    return sendOTPEmail({ to, code, expiryMinutes, studentName, regNumber, replyTo }, overrideEnv);
  }

  // DEDICATED ELEVATED ADMIN SECURITY AUTHORIZATION CODE
  if (type === 'admin_password_reset' || type === 'admin_security_code' || type === 'admin_code' || type === 'admin_otp') {
    return sendAdminSecurityCodeEmail({
      to,
      code,
      expiryMinutes: expiryMinutes || 15,
      adminName: payload.adminName || admin?.fullName || studentName || 'Administrator',
      roleTitle: payload.roleTitle || admin?.role || 'Portal Administrator',
      scope: payload.scope || admin?.scope || 'student_portal',
      replyTo
    }, overrideEnv);
  }

  // STUDENT PORTAL PASSWORD RESET
  if (type === 'password_reset') {
    return sendPasswordResetEmail({
      to,
      code,
      expiryMinutes,
      studentName: studentName || 'Student',
      regNumber: regNumber || '',
      replyTo
    }, overrideEnv);
  }

  if (type === 'admin_assignment') {
    return sendAdminAssignmentEmail({
      to,
      fullName: admin?.fullName || studentName || 'Administrator',
      scope: admin?.scope || 'student_portal',
      role: admin?.role || 'portal_admin',
      assignedLevel: admin?.assignedLevel || 'all',
      initialPassword: admin?.initialPassword || payload.initialPassword || '',
      portalAdminUrl: admin?.portalAdminUrl,
      assignedAt: admin?.assignedAt,
      replyTo
    }, overrideEnv);
  }

  if (type === 'payment_confirmation' && payment) {
    return sendPaymentConfirmationEmail({
      to,
      customerName: payment.customerName || studentName,
      reference: payment.reference,
      paymentType: payment.paymentType,
      amount: payment.amount,
      currency: payment.currency,
      paidAt: payment.paidAt,
      replyTo
    }, overrideEnv);
  }

  // INCOMING WEBSITE CONTACT FORM ENQUIRY
  if (type === 'contact_enquiry' || type === 'contact') {
    const template = renderContactEnquiryEmail({
      name: payload.name || payload.fullName || studentName || 'Website Visitor',
      email: payload.email || payload.senderEmail || '',
      subject: payload.subject || 'Website Enquiry',
      message: payload.message || payload.content || '',
      phone: payload.phone || '',
      receivedAt: payload.receivedAt || new Date().toISOString()
    });
    return sendEmail({
      to,
      subject: template.subject,
      html: template.html,
      text: template.text,
      replyTo: payload.email || replyTo,
      emailType: 'contact_enquiry',
      tags: [{ name: 'category', value: 'contact_enquiry' }]
    }, overrideEnv);
  }

  // HACKATHON REGISTRATION (ICT ADMIN NOTIFICATION)
  if (type === 'hackathon_registration') {
    const template = renderHackathonRegistrationEmail(payload);
    return sendEmail({
      to,
      subject: payload.subject || template.subject,
      html: template.html,
      text: template.text,
      replyTo: payload.replyTo || payload.leadEmail || 'ict.nacosfuto@gmail.com',
      emailType: 'hackathon_registration',
      tags: [{ name: 'category', value: 'hackathon_registration' }]
    }, overrideEnv);
  }

  // HACKATHON REGISTRATION (APPLICANT CONFIRMATION RECEIPT)
  if (type === 'hackathon_confirmation') {
    const template = renderHackathonConfirmationEmail(payload);
    return sendEmail({
      to,
      subject: payload.subject || template.subject,
      html: template.html,
      text: template.text,
      replyTo: payload.replyTo || 'ict.nacosfuto@gmail.com',
      emailType: 'hackathon_confirmation',
      tags: [{ name: 'category', value: 'hackathon_confirmation' }]
    }, overrideEnv);
  }

  // Default raw email dispatch
  return sendEmail({
    to,
    subject: subject || 'NACOS FUTO Portal Notification',
    html,
    text,
    replyTo,
    emailType: type || 'transactional'
  }, overrideEnv);
}

