/**
 * @file api/index.js
 * Consolidated Universal Serverless Function for NACOS FUTO
 * 
 * Packs ALL API endpoints into a single, high-performance Serverless Function using web standards:
 * 1. ID Card Payments (/api/payments/id-card/*)
 * 2. Departmental Dues Payments (/api/payments/dues/*)
 * 3. Universal Bachs Payments Engine & Webhooks (/api/payments/*, /api/webhooks/*)
 * 4. Backblaze B2 Secure Resource Storage (/api/download, /api/preview, /api/resource-storage)
 * 
 * Result: Total Serverless Functions deployed to Vercel = 1 (Vastly below Hobby plan limit of 12).
 */

import '../packages/supabase/src/server/loadEnv.js';
import crypto from 'crypto';
import { Readable } from 'stream';
import { supabase } from '../packages/supabase/src/client.js';
import {
  generateSitemapXml,
  buildCanonicalUrl,
  formatSitemapDate
} from '../packages/config/seo.js';
import {
  createPaymentCheckout,
  createIdCardCheckout,
  createDuesCheckout,
  getPaymentStatus,
  verifyBachsWebhookSignature,
  processBachsWebhook,
  resolveDynamicFee,
  getBachsConfig,
  getDynamicAcademicSession,
  verifyIdCardAccess,
  invalidateAuthoritativeSettingsCache
} from '../packages/supabase/src/server/bachs.js';
import {
  dispatchEmail,
  getEmailConfig,
  checkServerEmailRateLimit,
  checkDistributedRateLimit,
  recordServerEmailRequest
} from '../packages/supabase/src/server/emailDispatcher.js';
import { reportServerError } from '../packages/supabase/src/server/errorReporter.js';
import {
  isAllowedOrigin,
  sanitizeStorageKey,
  isSafeInlineMimeType,
  isSafeColumnList
} from '../packages/supabase/src/server/apiSecurityHelpers.js';
import { getB2AuthTokens as getSharedB2AuthTokens } from '../packages/supabase/src/server/b2StorageDispatcher.js';
import {
  handleStudentLogin,
  verifyAuthToken,
  handleSignupStep1,
  handleSignupStep2,
  handleSendOtp,
  handleVerifyOtp,
  handleCompleteSignup,
  handleForgotPasswordStep1,
  handleForgotPasswordStep2,
  handleCompleteResetPassword,
  handleSensitiveActionRequest,
  handleSensitiveActionVerify,
  handleSensitiveActionVerifyPassword,
  handleAdminDeleteStudent,
  handleVerifyHackathonStudent
} from '../packages/supabase/src/server/studentAuthApi.js';
import {
  handleElectoralAccreditation,
  handleSendElectoralCode,
  handleVerifyElectoralCode,
  handleGetSessionStatus,
  handleSubmitElectoralVote,
  handleGetAuthoritativeResults
} from '../packages/supabase/src/server/electraAuthApi.js';
import {
  handleAdminLogin,
  handleVerifyAdminSession,
  handleAdminForgotPassword,
  handleAdminResetPassword,
  handleAdminRequestAccessOtp,
  handleAdminVerifyAccessOtp,
  handleGetAdminUsers,
  handleCreateAdminUser,
  handleUpdateAdminStatus,
  handleUpdateAdminPermissions,
  handleDeleteAdminUser,
  handleResendAdminInvite,
  handleAdminDeleteElection,
  verifyAdminToken
} from '../packages/supabase/src/server/adminAuthApi.js';
import {
  getPaymentNotificationLogs,
  retryPaymentNotification
} from '../packages/supabase/src/server/paymentNotificationEngine.js';


// --- Backblaze B2 Helper (reuses shared b2StorageDispatcher for dev/prod parity) ---
async function getB2AuthTokens(forceRefresh = false) {
  return getSharedB2AuthTokens(process.env, forceRefresh);
}

// --- Body Parser Helper (with 2MB payload cap) ---
const MAX_REQUEST_BODY_BYTES = 2 * 1024 * 1024;
async function parseRequestBody(req, maxBytes = MAX_REQUEST_BODY_BYTES) {
  if (req.body && typeof req.body === 'object') {
    return req.body;
  }
  if (typeof req.body === 'string') {
    if (Buffer.byteLength(req.body, 'utf8') > maxBytes) {
      const err = new Error('Request payload exceeds maximum allowed size.');
      err.statusCode = 413;
      throw err;
    }
    try { return JSON.parse(req.body); } catch (_) { return {}; }
  }
  return new Promise((resolve, reject) => {
    let raw = '';
    let bytes = 0;
    let aborted = false;
    req.on('data', chunk => {
      if (aborted) return;
      bytes += Buffer.isBuffer(chunk) ? chunk.length : Buffer.byteLength(String(chunk), 'utf8');
      if (bytes > maxBytes) {
        aborted = true;
        const err = new Error('Request payload exceeds maximum allowed size.');
        err.statusCode = 413;
        reject(err);
        return;
      }
      raw += chunk;
    });
    req.on('end', () => {
      if (aborted) return;
      try {
        resolve(raw ? JSON.parse(raw) : {});
      } catch (_) {
        resolve({});
      }
    });
    req.on('error', () => { if (!aborted) resolve({}); });
  });
}

// --- Security Helpers (extracted to packages/supabase/src/server/apiSecurityHelpers.js) ---

function extractAdminToken(req, _fullUrl, body = null) {
  const authHeader = req.headers?.authorization || '';
  const bearer = authHeader.replace(/^Bearer\s+/i, '').trim();
  if (bearer) return bearer;
  const cookieHeader = req.headers?.cookie || '';
  const cookieMatch = cookieHeader.match(/(?:^|;\s*)nacos_admin_token=([^;]+)/);
  if (cookieMatch?.[1]) return decodeURIComponent(cookieMatch[1]);
  return body?.token || '';
}

function hasAdminScope(adminSession, allowedScopes = []) {
  if (!adminSession) return false;
  const scope = String(adminSession.scope || '').toLowerCase().trim();
  const role = String(adminSession.role || '').toLowerCase().trim();
  if (
    adminSession.is_super_admin === true ||
    scope === 'super_admin' ||
    scope === 'superadmin' ||
    scope === 'all' ||
    role === 'super_admin' ||
    role === 'superadmin'
  ) {
    return true;
  }
  return allowedScopes.includes(scope) || allowedScopes.includes(role);
}

function setAdminSessionCookie(res, token) {
  const isProd = process.env.NODE_ENV === 'production' || Boolean(process.env.VERCEL);
  const secureFlag = isProd ? '; Secure' : '';
  res.setHeader(
    'Set-Cookie',
    `nacos_admin_token=${encodeURIComponent(token)}; HttpOnly; SameSite=Strict; Path=/; Max-Age=3600${secureFlag}`
  );
}

function clearAdminSessionCookie(res) {
  const isProd = process.env.NODE_ENV === 'production' || Boolean(process.env.VERCEL);
  const secureFlag = isProd ? '; Secure' : '';
  res.setHeader(
    'Set-Cookie',
    `nacos_admin_token=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0${secureFlag}`
  );
}

function requireAdminSession(req, fullUrl, body = null) {
  const token = extractAdminToken(req, fullUrl, body);
  if (!token) return null;
  return verifyAdminToken(token);
}

function setStudentSessionCookie(res, token) {
  const isProd = process.env.NODE_ENV === 'production' || Boolean(process.env.VERCEL);
  const secureFlag = isProd ? '; Secure' : '';
  res.setHeader(
    'Set-Cookie',
    `nacos_student_token=${encodeURIComponent(token)}; HttpOnly; SameSite=Strict; Path=/; Max-Age=86400${secureFlag}`
  );
}

function clearStudentSessionCookie(res) {
  const isProd = process.env.NODE_ENV === 'production' || Boolean(process.env.VERCEL);
  const secureFlag = isProd ? '; Secure' : '';
  res.setHeader(
    'Set-Cookie',
    `nacos_student_token=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0${secureFlag}`
  );
}

function extractStudentSession(req, body = null) {
  const authHeader = req.headers?.authorization || '';
  const bearer = authHeader.replace(/^Bearer\s+/i, '').trim();
  const cookieHeader = req.headers?.cookie || '';
  const cookieMatch = cookieHeader.match(/(?:^|;\s*)nacos_student_token=([^;]+)/);
  const cookieToken = cookieMatch?.[1] ? decodeURIComponent(cookieMatch[1]) : '';
  const candidates = [
    bearer,
    cookieToken,
    req.headers?.['x-student-session'] || '',
    body?.sessionToken || '',
    body?.studentSessionToken || ''
  ].filter(Boolean);
  for (const tok of candidates) {
    const verified = verifyAuthToken(tok);
    if (verified && verified.type === 'STUDENT_SESSION' && (verified.sub || verified.regNo)) {
      return verified;
    }
  }
  return null;
}

function normalizeRegKey(val) {
  return String(val || '').replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
}

function isStudentOwner(session, { registrationNumber, studentId } = {}) {
  if (!session) return false;
  const sessId = String(session.sub || '').trim();
  const sessReg = normalizeRegKey(session.regNo);
  const reqId = String(studentId || '').trim();
  const reqReg = normalizeRegKey(registrationNumber);
  if (reqId && sessId && reqId === sessId) return true;
  if (reqReg && sessReg && reqReg === sessReg) return true;
  return false;
}

const PUBLIC_DOWNLOAD_PREFIXES = [
  'electra/',
  'manifestos/',
  'resources/',
  'past-questions/',
  'handouts/',
  'materials/',
  'course-materials/',
  'courses/',
  'public/'
];

function isPublicStorageKey(cleanKey) {
  const lower = String(cleanKey || '').toLowerCase();
  return PUBLIC_DOWNLOAD_PREFIXES.some(prefix => lower.startsWith(prefix));
}

function sanitizePaymentStatusResponse(result) {
  if (!result || typeof result !== 'object') return result;
  const { payment, ...safeTop } = result;
  if (!payment || typeof payment !== 'object') return safeTop;
  return {
    ...safeTop,
    payment: {
      id: payment.id,
      reference: payment.reference,
      payment_type: payment.payment_type,
      amount: payment.amount,
      currency: payment.currency,
      status: payment.status,
      academic_session: payment.academic_session || payment.metadata?.academic_session || payment.metadata?.academicSession || null,
      level: payment.level || payment.metadata?.level || null,
      paid_at: payment.paid_at || null,
      created_at: payment.created_at || null
    }
  };
}

export default async function handler(req, res) {
  // 1. Restricted CORS Headers (Explicit Origin Allow-List)
  const requestOrigin = req.headers.origin;
  if (requestOrigin && isAllowedOrigin(requestOrigin)) {
    res.setHeader('Access-Control-Allow-Origin', requestOrigin);
    res.setHeader('Access-Control-Allow-Credentials', 'true');
    res.setHeader('Vary', 'Origin');
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Bachs-Signature, x-student-session');
  res.setHeader('X-Content-Type-Options', 'nosniff');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  // 2. Resolve Incoming Path
  const fullUrl = new URL(req.url, 'http://localhost');
  let pathname = fullUrl.pathname;
  
  // If rewritten via ?_apiPath= or ?route=
  const rewritePath = fullUrl.searchParams.get('_apiPath') || fullUrl.searchParams.get('route');
  if (rewritePath) {
    pathname = rewritePath.startsWith('/') ? rewritePath : `/${rewritePath}`;
    if (!pathname.startsWith('/api')) {
      pathname = `/api${pathname}`;
    }
  }

  // Clean trailing slash
  const route = pathname.replace(/\/+$/, '');
  const method = req.method;

  try {
    // =========================================================================
    // 2B. OPERATIONAL HEALTH & READINESS PROBE (/api/health)
    // =========================================================================
    if (route === '/api/health' && method === 'GET') {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      const hasSessionSecret = Boolean(process.env.SESSION_SECRET);
      const hasServiceRoleKey = Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY);
      const hasSupabase = Boolean(supabase);
      const isProd = process.env.NODE_ENV === 'production' || Boolean(process.env.VERCEL);
      const healthy = hasSupabase && (!isProd || (hasSessionSecret && hasServiceRoleKey));
      return res.status(healthy ? 200 : 503).json({
        status: healthy ? 'ok' : 'degraded',
        service: 'nacosfuto-api',
        timestamp: new Date().toISOString(),
        checks: {
          supabase: hasSupabase ? 'configured' : 'missing',
          serviceRoleKey: hasServiceRoleKey ? 'configured' : 'missing',
          sessionSecret: hasSessionSecret ? 'configured' : 'missing'
        }
      });
    }

    // =========================================================================
    // 2C. DYNAMIC CACHED XML SITEMAP (/sitemap.xml -> /api/seo/sitemap)
    // =========================================================================
    if (route === '/api/seo/sitemap' && (method === 'GET' || method === 'HEAD')) {
      const extraEntries = [];

      if (supabase) {
        const [newsResult, coursesResult] = await Promise.allSettled([
          (async () => {
            const { data, error } = await supabase
              .from('news_articles')
              .select('slug, published_at, created_at')
              .eq('is_published', true)
              .order('published_at', { ascending: false })
              .limit(500);

            if (!error && Array.isArray(data) && data.length > 0) {
              return data;
            }

            const { data: fallbackRow } = await supabase
              .from('id_card_settings')
              .select('academic_session')
              .eq('id', 'store_news')
              .maybeSingle();

            if (fallbackRow?.academic_session) {
              try {
                const parsed = JSON.parse(fallbackRow.academic_session);
                if (Array.isArray(parsed)) {
                  return parsed.filter((item) => item && item.is_published !== false && item.slug);
                }
              } catch { /* ignore malformed fallback JSON */ }
            }
            return [];
          })(),
          (async () => {
            const { data, error } = await supabase
              .from('upskill_courses')
              .select('id, updated_at, created_at')
              .eq('is_published', true)
              .order('created_at', { ascending: false })
              .limit(500);

            if (!error && Array.isArray(data) && data.length > 0) {
              return data;
            }

            const { data: fallbackRow } = await supabase
              .from('id_card_settings')
              .select('academic_session')
              .eq('id', 'store_upskill_courses')
              .maybeSingle();

            if (fallbackRow?.academic_session) {
              try {
                const parsed = JSON.parse(fallbackRow.academic_session);
                if (Array.isArray(parsed)) {
                  return parsed.filter((item) => item && item.is_published !== false && item.id);
                }
              } catch { /* ignore malformed fallback JSON */ }
            }
            return [];
          })()
        ]);

        if (newsResult.status === 'fulfilled' && Array.isArray(newsResult.value)) {
          for (const article of newsResult.value) {
            const slug = String(article?.slug || '').trim();
            if (!slug) continue;
            extraEntries.push({
              loc: buildCanonicalUrl(`/news/${encodeURIComponent(slug)}`),
              lastmod: formatSitemapDate(article.updated_at || article.published_at || article.created_at),
              changefreq: 'weekly',
              priority: '0.8'
            });
          }
        }

        if (coursesResult.status === 'fulfilled' && Array.isArray(coursesResult.value)) {
          for (const course of coursesResult.value) {
            const id = String(course?.id || '').trim();
            if (!id) continue;
            extraEntries.push({
              loc: buildCanonicalUrl(`/upskill-hub/courses/${encodeURIComponent(id)}`),
              lastmod: formatSitemapDate(course.updated_at || course.created_at),
              changefreq: 'weekly',
              priority: '0.8'
            });
          }
        }
      }

      const xml = generateSitemapXml({ extraEntries });
      res.setHeader('Content-Type', 'application/xml; charset=utf-8');
      res.setHeader('Cache-Control', 'public, s-maxage=3600, stale-while-revalidate=86400');
      if (method === 'HEAD') {
        return res.status(200).end();
      }
      return res.status(200).send(xml);
    }

    // =========================================================================
    // 3. BACHS UNIVERSAL PAYMENTS ENGINE (ID Card, Departmental Dues, Custom)
    // =========================================================================

    // Dues Checkout
    if (route === '/api/payments/dues/create-checkout' && method === 'POST') {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      const body = await parseRequestBody(req);
      const adminSession = requireAdminSession(req, fullUrl, body);
      const studentSession = adminSession ? null : extractStudentSession(req, body);
      if (!adminSession && !studentSession) {
        return res.status(401).json({ error: 'Unauthorized: Valid student or administrator session required to initiate checkout.' });
      }
      if (studentSession && body.student) {
        const reqReg = body.student.registration_number || body.student.matric_number || body.student.matric;
        const reqId = body.student.id;
        if ((reqReg || reqId) && !isStudentOwner(studentSession, { registrationNumber: reqReg, studentId: reqId })) {
          return res.status(403).json({ error: 'Forbidden: Students may only initiate checkout for their own account.' });
        }
      }
      const rawOrigin = body.returnBaseUrl || req.headers.origin || '';
      const safeOrigin = isAllowedOrigin(rawOrigin) ? rawOrigin : `https://${req.headers.host || 'nacosfuto.com.ng'}`;
      const authoritativeStudent = studentSession
        ? { ...(body.student || {}), id: studentSession.sub || body.student?.id, registration_number: studentSession.regNo || body.student?.registration_number }
        : body.student;
      const result = await createDuesCheckout({
        student: authoritativeStudent,
        returnBaseUrl: safeOrigin,
        academicSession: body.academicSession,
        level: body.level
      });
      return res.status(result.statusCode || (result.error ? 400 : 200)).json(result);
    }

    // ID Card Checkout
    if (route === '/api/payments/id-card/create-checkout' && method === 'POST') {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      const body = await parseRequestBody(req);
      const adminSession = requireAdminSession(req, fullUrl, body);
      const studentSession = adminSession ? null : extractStudentSession(req, body);
      if (!adminSession && !studentSession) {
        return res.status(401).json({ error: 'Unauthorized: Valid student or administrator session required to initiate checkout.' });
      }
      if (studentSession && body.student) {
        const reqReg = body.student.registration_number || body.student.matric_number || body.student.matric;
        const reqId = body.student.id;
        if ((reqReg || reqId) && !isStudentOwner(studentSession, { registrationNumber: reqReg, studentId: reqId })) {
          return res.status(403).json({ error: 'Forbidden: Students may only initiate checkout for their own account.' });
        }
      }
      const rawOrigin = body.returnBaseUrl || req.headers.origin || '';
      const safeOrigin = isAllowedOrigin(rawOrigin) ? rawOrigin : `https://${req.headers.host || 'nacosfuto.com.ng'}`;
      const authoritativeStudent = studentSession
        ? { ...(body.student || {}), id: studentSession.sub || body.student?.id, registration_number: studentSession.regNo || body.student?.registration_number }
        : body.student;
      const result = await createIdCardCheckout({
        student: authoritativeStudent,
        returnBaseUrl: safeOrigin,
        academicSession: body.academicSession,
        level: body.level
      });
      return res.status(result.statusCode || (result.error ? 400 : 200)).json(result);
    }

    // Universal Checkout
    if (route === '/api/payments/create-checkout' && method === 'POST') {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      const body = await parseRequestBody(req);
      const adminSession = requireAdminSession(req, fullUrl, body);
      const studentSession = adminSession ? null : extractStudentSession(req, body);
      if (!adminSession && !studentSession) {
        return res.status(401).json({ error: 'Unauthorized: Valid student or administrator session required to initiate checkout.' });
      }
      if (studentSession && body.student) {
        const reqReg = body.student.registration_number || body.student.matric_number || body.student.matric;
        const reqId = body.student.id;
        if ((reqReg || reqId) && !isStudentOwner(studentSession, { registrationNumber: reqReg, studentId: reqId })) {
          return res.status(403).json({ error: 'Forbidden: Students may only initiate checkout for their own account.' });
        }
      }
      const rawOrigin = body.returnBaseUrl || req.headers.origin || '';
      const safeOrigin = isAllowedOrigin(rawOrigin) ? rawOrigin : `https://${req.headers.host || 'nacosfuto.com.ng'}`;
      const authoritativeStudent = studentSession
        ? { ...(body.student || {}), id: studentSession.sub || body.student?.id, registration_number: studentSession.regNo || body.student?.registration_number }
        : body.student;
      const result = await createPaymentCheckout({
        paymentType: body.paymentType,
        title: body.title,
        student: authoritativeStudent,
        customer: body.customer,
        metadata: body.metadata,
        returnBaseUrl: safeOrigin,
        redirectPath: body.redirectPath,
        cancelPath: body.cancelPath
      });
      return res.status(result.statusCode || (result.error ? 400 : 200)).json(result);
    }

    // Payment Status Checks (Dues, ID Card, Universal) — Authenticated & Ownership-Scoped (SEC-01)
    if (
      (route === '/api/payments/status' ||
       route === '/api/payments/dues/status' ||
       route === '/api/payments/id-card/status') &&
      method === 'GET'
    ) {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      const adminSession = requireAdminSession(req, fullUrl);
      const isPortalAdmin = adminSession && hasAdminScope(adminSession, ['student_portal', 'portal', 'portal_admin']);
      const studentSession = isPortalAdmin ? null : extractStudentSession(req);
      if (!isPortalAdmin && !studentSession) {
        return res.status(401).json({ error: 'Unauthorized: Valid student or administrator session required to view payment status.' });
      }

      const reference = fullUrl.searchParams.get('reference');
      const checkoutId = fullUrl.searchParams.get('checkoutId') || fullUrl.searchParams.get('checkout_id');
      let paymentType = fullUrl.searchParams.get('paymentType');
      if (route.includes('/dues/')) paymentType = 'DEPARTMENTAL_DUES';
      if (route.includes('/id-card/')) paymentType = 'ID_CARD';
      const registrationNumber = fullUrl.searchParams.get('registrationNumber') || fullUrl.searchParams.get('matricNumber');
      const studentId = fullUrl.searchParams.get('studentId');
      const level = fullUrl.searchParams.get('level');

      // Block student querying another student's identifier up front
      if (studentSession && (registrationNumber || studentId)) {
        if (!isStudentOwner(studentSession, { registrationNumber, studentId })) {
          return res.status(403).json({ error: 'Forbidden: Students may only view their own payment status.' });
        }
      }

      const result = await getPaymentStatus({
        reference,
        checkoutId,
        paymentType,
        registrationNumber: studentSession ? (registrationNumber || studentSession.regNo) : registrationNumber,
        studentId: studentSession ? (studentId || studentSession.sub) : studentId,
        level
      });

      // Verify ownership of the looked-up payment record when queried by reference/checkoutId
      if (studentSession && result?.payment) {
        const ownerMatch = isStudentOwner(studentSession, {
          registrationNumber: result.payment.registration_number || result.payment.matric_number,
          studentId: result.payment.student_id
        });
        if (!ownerMatch) {
          return res.status(403).json({ error: 'Forbidden: You do not have permission to access this payment record.' });
        }
      }

      return res.status(result.statusCode || 200).json(isPortalAdmin ? result : sanitizePaymentStatusResponse(result));
    }

    // ID Card Access Verification Endpoint (Authenticated, Enforces Active Level and Payment Checks) (SEC-04)
    if (
      (route === '/api/id-card/verify-access' ||
       route === '/api/payments/id-card/verify-access' ||
       route === '/api/id-card/eligibility') &&
      (method === 'GET' || method === 'POST')
    ) {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      let body = {};
      if (method === 'POST') {
        try { body = await parseRequestBody(req); } catch (_) {}
      }
      const adminSession = requireAdminSession(req, fullUrl, body);
      const isPortalAdmin = adminSession && hasAdminScope(adminSession, ['student_portal', 'portal', 'portal_admin']);
      const studentSession = isPortalAdmin ? null : extractStudentSession(req, body);
      if (!isPortalAdmin && !studentSession) {
        return res.status(401).json({ allowed: false, isPaid: false, error: 'Unauthorized: Valid student or administrator session required.' });
      }

      const regNo = fullUrl.searchParams.get('registrationNumber') || fullUrl.searchParams.get('matricNumber') || body.registrationNumber || body.matricNumber || body.regNo;
      const studentId = fullUrl.searchParams.get('studentId') || body.studentId;
      const requestedLevel = fullUrl.searchParams.get('level') || body.level;
      const requestedSession = fullUrl.searchParams.get('academicSession') || fullUrl.searchParams.get('session') || body.academicSession || body.session;

      if (studentSession && (regNo || studentId)) {
        if (!isStudentOwner(studentSession, { registrationNumber: regNo, studentId })) {
          return res.status(403).json({ allowed: false, isPaid: false, error: 'Forbidden: Students may only verify their own ID card eligibility.' });
        }
      }

      const result = await verifyIdCardAccess({
        registrationNumber: studentSession ? (regNo || studentSession.regNo) : regNo,
        studentId: studentSession ? (studentId || studentSession.sub) : studentId,
        requestedLevel,
        requestedSession
      });

      return res.status(result.statusCode || 200).json(result);
    }

    // Dynamic Fees Getter & Setter
    if (route === '/api/payments/fees') {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      if (method === 'GET') {
        const feeKey = fullUrl.searchParams.get('feeKey') || fullUrl.searchParams.get('paymentType');
        if (feeKey) {
          const key = feeKey.toLowerCase();
          const amount = await resolveDynamicFee({ paymentType: key });
          return res.status(200).json({ feeKey: key, amount, currency: 'NGN' });
        }
        // Fetch all active fees from Supabase id_card_settings
        let fees = [];
        if (supabase) {
          const { data } = await supabase
            .from('id_card_settings')
            .select('id, id_card_fee, academic_session, is_application_open')
            .in('id', ['default', 'dues']);
          if (data) {
            fees = data.map(r => ({
              fee_key: r.id === 'default' ? 'id_card' : r.id,
              amount: r.id_card_fee,
              academic_session: r.academic_session,
              is_active: r.is_application_open
            }));
          }
        }
        return res.status(200).json({ fees });
      }

      if (method === 'POST') {
        const body = await parseRequestBody(req);
        const adminSession = requireAdminSession(req, fullUrl, body);
        if (!adminSession) {
          return res.status(401).json({ error: 'Unauthorized: Administrator authentication required to update fees.' });
        }
        if (!hasAdminScope(adminSession, ['student_portal', 'portal', 'portal_admin'])) {
          return res.status(403).json({ error: 'Forbidden: Portal Admin or Super Admin privileges required to update fees.' });
        }
        const key = String(body.feeKey || '').trim().toLowerCase();
        const num = Number(body.amount);
        const ALLOWED_FEE_KEYS = new Set(['default', 'id_card', 'idcard', 'dues', 'departmental_dues']);
        if (!ALLOWED_FEE_KEYS.has(key) || isNaN(num) || num <= 0) {
          return res.status(400).json({ error: 'Valid feeKey (id_card or dues) and positive amount required.' });
        }
        const rowId = (key === 'id_card' || key === 'idcard' || key === 'default') ? 'default' : 'dues';
        const now = new Date().toISOString();
        if (supabase) {
          const { error: feeError } = await supabase.from('id_card_settings').upsert({
            id: rowId,
            id_card_fee: num,
            academic_session: body.academicSession || getDynamicAcademicSession(),
            updated_at: now
          });
          if (feeError) {
            return res.status(500).json({ error: 'Failed to persist updated fee setting.' });
          }
        }
        invalidateAuthoritativeSettingsCache();
        return res.status(200).json({ success: true, feeKey: key, amount: num });
      }
    }

    // Bachs Authoritative Webhooks & Reachability Verification (explicit allowlist only)
    const BACHS_WEBHOOK_ROUTES = new Set([
      '/api/payments/webhook',
      '/api/webhooks/bachs',
      '/api/webhook',
      '/api/webhooks',
      '/api/payments/bachs-webhook',
      '/api/bachs/webhook',
      '/api/bachs-webhook'
    ]);
    const isBachsWebhookRoute = BACHS_WEBHOOK_ROUTES.has(route);

    if (isBachsWebhookRoute) {
      // 1. Challenge query parameter echo (for automated webhook registration)
      if (fullUrl.searchParams.has('challenge') || fullUrl.searchParams.has('hub.challenge')) {
        const rawChallenge = String(fullUrl.searchParams.get('challenge') || fullUrl.searchParams.get('hub.challenge') || '');
        const safeChallenge = rawChallenge.replace(/[^a-zA-Z0-9._:-]/g, '').slice(0, 256);
        res.setHeader('Content-Type', 'text/plain; charset=utf-8');
        res.setHeader('X-Content-Type-Options', 'nosniff');
        return res.status(200).send(safeChallenge);
      }

      // 2. Health check / Reachability probe (GET / HEAD / OPTIONS)
      if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
        return res.status(200).json({
          status: 'ok',
          service: 'nacos-bachs-webhook-receiver',
          gateway: 'Bachs.io',
          ready: true,
          timestamp: new Date().toISOString()
        });
      }

      // 3. POST Webhook Delivery
      if (method === 'POST') {
        let rawBody = '';
        if (req.rawBody) {
          rawBody = typeof req.rawBody === 'string' ? req.rawBody : req.rawBody.toString('utf8');
        } else if (typeof req.body === 'string') {
          rawBody = req.body;
        } else if (req.body && typeof req.body === 'object') {
          rawBody = JSON.stringify(req.body);
        } else {
          rawBody = await new Promise((resolve, reject) => {
            let b = '';
            let bytes = 0;
            let aborted = false;
            req.on('data', c => {
              if (aborted) return;
              bytes += Buffer.isBuffer(c) ? c.length : Buffer.byteLength(String(c), 'utf8');
              if (bytes > MAX_REQUEST_BODY_BYTES) {
                aborted = true;
                const err = new Error('Webhook payload exceeds maximum allowed size.');
                err.statusCode = 413;
                reject(err);
                return;
              }
              b += c;
            });
            req.on('end', () => { if (!aborted) resolve(b); });
            req.on('error', () => { if (!aborted) resolve(''); });
          });
        }
        if (Buffer.byteLength(rawBody, 'utf8') > MAX_REQUEST_BODY_BYTES) {
          return res.status(413).json({ error: 'Webhook payload exceeds maximum allowed size.' });
        }

        let payload = {};
        try {
          payload = typeof req.body === 'object' && req.body !== null ? req.body : JSON.parse(rawBody || '{}');
        } catch (_) {
          payload = {};
        }

        // Support challenge in POST body
        if (payload.challenge || payload['hub.challenge']) {
          const safeChallenge = String(payload.challenge || payload['hub.challenge'] || '').replace(/[^a-zA-Z0-9._:-]/g, '').slice(0, 256);
          res.setHeader('Content-Type', 'text/plain; charset=utf-8');
          res.setHeader('X-Content-Type-Options', 'nosniff');
          return res.status(200).send(safeChallenge);
        }

        const eventType = String(payload.event_type || payload.type || payload.event || '').toLowerCase();
        const isPingEvent = eventType === 'ping' || eventType === 'test' || eventType === 'webhook.test' || !rawBody;

        // Extract signature from possible header conventions
        const signature = 
          req.headers['x-bachs-signature'] || 
          req.headers['x-signature'] || 
          req.headers['bachs-signature'] ||
          req.headers['x-hub-signature-256'] ||
          req.headers['x-webhook-signature'];

        // If it's a reachability ping without signature or explicit test probe
        if (isPingEvent) {
          return res.status(200).json({
            status: 'ok',
            message: 'Webhook endpoint is reachable and operational.',
            service: 'nacos-bachs-webhook-receiver'
          });
        }

        // Enforce strict blocking webhook signature verification
        const signatureValid = verifyBachsWebhookSignature(rawBody, signature);
        if (!signatureValid) {
          console.warn('[Bachs Webhook] Rejected request with missing or invalid signature.');
          return res.status(401).json({ error: 'Invalid or missing webhook signature.' });
        }

        const result = await processBachsWebhook(payload);
        return res.status(200).json({
          received: true,
          ...result
        });
      }
    }

    // Sandbox / Local Simulation Endpoint (Disabled in Production)
    if (route === '/api/payments/simulate-success' && method === 'POST') {
      if (process.env.NODE_ENV === 'production' || process.env.VERCEL_ENV === 'production') {
        return res.status(404).json({ error: 'Endpoint not available in production.' });
      }
      const body = await parseRequestBody(req);
      const adminSession = requireAdminSession(req, fullUrl, body);
      if (!adminSession) {
        return res.status(401).json({ error: 'Unauthorized: Admin session required for payment simulation.' });
      }
      const { reference, paymentType = 'ID_CARD' } = body;
      if (!reference) {
        return res.status(400).json({ error: 'Missing payment reference.' });
      }
      let simAmount = body.amount ? Number(body.amount) : null;
      if (!simAmount && supabase) {
        const { data: pRec } = await supabase.from('payments').select('amount').eq('reference', reference).maybeSingle();
        if (pRec?.amount) simAmount = Number(pRec.amount);
      }
      if (!simAmount) {
        simAmount = await resolveDynamicFee({ paymentType });
      }
      const simEvent = {
        event_type: 'payment.successful',
        id: `sim_evt_${Date.now()}`,
        data: {
          reference,
          amount: simAmount,
          currency: 'NGN',
          status: 'successful',
          payment_id: `bachs_tx_${Date.now()}`
        }
      };
      const result = await processBachsWebhook(simEvent);
      return res.status(result.statusCode || 200).json(result);
    }

    // =========================================================================
    // 4. RESOURCE HUB BACKBLAZE B2 STORAGE (Token & Secure File Proxy)
    // =========================================================================

    if ((route === '/api/b2-download-token' || route === '/api/resource-storage') && method === 'GET') {
      const adminSession = requireAdminSession(req, fullUrl);
      if (!adminSession) {
        return res.status(401).json({ error: 'Unauthorized: Administrator session required to request storage tokens.' });
      }
      if (!hasAdminScope(adminSession, ['student_portal', 'portal', 'portal_admin', 'upskill_admin', 'upskill'])) {
        return res.status(403).json({ error: 'Forbidden: Portal or Upskill Admin privileges required.' });
      }
      const auth = await getB2AuthTokens();
      const requestedPrefix = sanitizeStorageKey(fullUrl.searchParams.get('prefix') || '');
      if (!requestedPrefix) {
        return res.status(400).json({ error: 'Explicit storage key prefix is required.' });
      }
      const dlRes = await fetch(`${auth.apiUrl}/b2api/v3/b2_get_download_authorization`, {
        method: 'POST',
        headers: { Authorization: auth.authorizationToken, 'Content-Type': 'application/json' },
        body: JSON.stringify({ bucketId: auth.bucketId, fileNamePrefix: requestedPrefix, validDurationInSeconds: 900 })
      });
      const dlData = await dlRes.json();
      return res.status(200).json({
        authorizationToken: dlData.authorizationToken,
        downloadUrl: auth.downloadUrl,
        bucketName: auth.bucketName,
        expiresAt: Date.now() + 14 * 60 * 1000
      });
    }

    if (route === '/api/download' && method === 'GET') {
      const storageKey = fullUrl.searchParams.get('key') || fullUrl.searchParams.get('storageKey');
      const fileName = fullUrl.searchParams.get('name') || fullUrl.searchParams.get('fileName') || 'document.pdf';
      const cleanKey = sanitizeStorageKey(storageKey);
      if (!cleanKey) return res.status(400).json({ error: 'Invalid or missing storage key' });
      // SEC-03: Require admin/student session for non-public B2 storage prefixes
      if (!isPublicStorageKey(cleanKey)) {
        const adminSession = requireAdminSession(req, fullUrl);
        const studentSession = adminSession ? null : extractStudentSession(req);
        if (!adminSession && !studentSession) {
          return res.status(401).json({ error: 'Unauthorized: Authentication required to access this file.' });
        }
        if (!adminSession && /^(admin|backups|exports|private|audit|votes|electra-private)\//i.test(cleanKey)) {
          return res.status(403).json({ error: 'Forbidden: Administrator privileges required to access this file.' });
        }
      }
      let auth = await getB2AuthTokens();
      const b2FileUrl = `${auth.downloadUrl}/file/${auth.bucketName}/${cleanKey}`;
      let b2Res = await fetch(b2FileUrl, { headers: { Authorization: auth.authorizationToken } });
      if (!b2Res.ok && b2Res.status === 401) {
        auth = await getB2AuthTokens(true);
        b2Res = await fetch(b2FileUrl, { headers: { Authorization: auth.authorizationToken } });
      }
      if (!b2Res.ok) return res.status(b2Res.status).json({ error: `Storage provider status ${b2Res.status}` });

      const contentType = b2Res.headers.get('content-type') || 'application/octet-stream';
      const contentLength = Number(b2Res.headers.get('content-length') || 0);
      const safeName = String(fileName).replace(/[^a-zA-Z0-9._-]/g, '_');

      // Avoid Vercel serverless 4.5MB response payload limit by redirecting large files to signed B2 URL
      if (contentLength > 4 * 1024 * 1024) {
        const dlRes = await fetch(`${auth.apiUrl}/b2api/v3/b2_get_download_authorization`, {
          method: 'POST',
          headers: { Authorization: auth.authorizationToken, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            bucketId: auth.bucketId,
            fileNamePrefix: cleanKey,
            validDurationInSeconds: 300,
            b2ContentDisposition: `attachment; filename="${safeName}"`
          })
        });
        const dlData = await dlRes.json().catch(() => ({}));
        if (dlRes.ok && dlData.authorizationToken) {
          return res.redirect(302, `${b2FileUrl}?Authorization=${encodeURIComponent(dlData.authorizationToken)}`);
        }
      }

      res.setHeader('Content-Type', contentType);
      if (contentLength > 0) res.setHeader('Content-Length', String(contentLength));
      res.setHeader('Content-Disposition', `attachment; filename="${safeName}"`);
      res.setHeader('Cache-Control', 'private, max-age=300');

      // Stream response directly to avoid buffering full files in serverless memory
      if (b2Res.body && typeof Readable.fromWeb === 'function') {
        const nodeStream = Readable.fromWeb(b2Res.body);
        nodeStream.on('error', () => {
          if (!res.headersSent) {
            res.status(502).json({ error: 'Stream interrupted while downloading file.' });
          } else {
            res.end();
          }
        });
        return nodeStream.pipe(res);
      }
      const arrayBuffer = await b2Res.arrayBuffer();
      return res.send(Buffer.from(arrayBuffer));
    }

    if (route === '/api/preview' && method === 'GET') {
      const storageKey = fullUrl.searchParams.get('key') || fullUrl.searchParams.get('storageKey');
      const cleanKey = sanitizeStorageKey(storageKey);
      if (!cleanKey) return res.status(400).json({ error: 'Invalid or missing storage key' });
      // SEC-03: Require admin/student session for non-public B2 storage prefixes
      if (!isPublicStorageKey(cleanKey)) {
        const adminSession = requireAdminSession(req, fullUrl);
        const studentSession = adminSession ? null : extractStudentSession(req);
        if (!adminSession && !studentSession) {
          return res.status(401).json({ error: 'Unauthorized: Authentication required to preview this file.' });
        }
        if (!adminSession && /^(admin|backups|exports|private|audit|votes|electra-private)\//i.test(cleanKey)) {
          return res.status(403).json({ error: 'Forbidden: Administrator privileges required to preview this file.' });
        }
      }
      let auth = await getB2AuthTokens();
      const b2FileUrl = `${auth.downloadUrl}/file/${auth.bucketName}/${cleanKey}`;
      let b2Res = await fetch(b2FileUrl, { headers: { Authorization: auth.authorizationToken } });
      if (!b2Res.ok && b2Res.status === 401) {
        auth = await getB2AuthTokens(true);
        b2Res = await fetch(b2FileUrl, { headers: { Authorization: auth.authorizationToken } });
      }
      if (!b2Res.ok) return res.status(b2Res.status).json({ error: `Storage provider status ${b2Res.status}` });

      const contentType = b2Res.headers.get('content-type') || 'application/pdf';
      const contentLength = Number(b2Res.headers.get('content-length') || 0);
      const safeInline = isSafeInlineMimeType(contentType);

      if (contentLength > 4 * 1024 * 1024) {
        const dlRes = await fetch(`${auth.apiUrl}/b2api/v3/b2_get_download_authorization`, {
          method: 'POST',
          headers: { Authorization: auth.authorizationToken, 'Content-Type': 'application/json' },
          body: JSON.stringify({ bucketId: auth.bucketId, fileNamePrefix: cleanKey, validDurationInSeconds: 300 })
        });
        const dlData = await dlRes.json().catch(() => ({}));
        if (dlRes.ok && dlData.authorizationToken) {
          return res.redirect(302, `${b2FileUrl}?Authorization=${encodeURIComponent(dlData.authorizationToken)}`);
        }
      }

      res.setHeader('Content-Type', safeInline ? contentType : 'application/octet-stream');
      if (contentLength > 0) res.setHeader('Content-Length', String(contentLength));
      res.setHeader('Content-Disposition', safeInline ? 'inline' : 'attachment');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'private, max-age=300');

      // Stream response directly to avoid buffering full files in serverless memory
      if (b2Res.body && typeof Readable.fromWeb === 'function') {
        const nodeStream = Readable.fromWeb(b2Res.body);
        nodeStream.on('error', () => {
          if (!res.headersSent) {
            res.status(502).json({ error: 'Stream interrupted while previewing file.' });
          } else {
            res.end();
          }
        });
        return nodeStream.pipe(res);
      }
      const arrayBuffer = await b2Res.arrayBuffer();
      return res.send(Buffer.from(arrayBuffer));
    }

    // Backblaze B2 Upload Target Generation & Management (Admin Authenticated)
    if (route === '/api/resource-storage' && method === 'POST') {
      const body = await parseRequestBody(req);
      const adminSession = requireAdminSession(req, fullUrl, body);
      if (!adminSession) {
        return res.status(401).json({ error: 'Unauthorized: Administrator session required for storage mutations.' });
      }
      if (!hasAdminScope(adminSession, ['student_portal', 'portal', 'portal_admin', 'upskill_admin', 'upskill'])) {
        return res.status(403).json({ error: 'Forbidden: Portal or Upskill Admin privileges required for storage mutations.' });
      }
      const { action } = body;
      const storageKey = body.storageKey ? sanitizeStorageKey(body.storageKey) : null;
      if (body.storageKey && !storageKey) {
        return res.status(400).json({ error: 'Invalid storageKey.' });
      }
      const auth = await getB2AuthTokens();

      if (action === 'get-upload-url' || action === 'presign-upload') {
        const upRes = await fetch(`${auth.apiUrl}/b2api/v3/b2_get_upload_url`, {
          method: 'POST',
          headers: {
            Authorization: auth.authorizationToken,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({ bucketId: auth.bucketId })
        });
        if (!upRes.ok) {
          const errData = await upRes.json().catch(() => ({}));
          return res.status(upRes.status).json({ error: 'Failed to obtain B2 upload target', details: errData });
        }
        const upTarget = await upRes.json();
        return res.status(200).json({
          success: true,
          uploadUrl: upTarget.uploadUrl,
          authorizationToken: upTarget.authorizationToken,
          storageKey,
          bucket: auth.bucketName
        });
      }

      if (action === 'upload-file' || action === 'direct-upload') {
        const { fileBase64, mimeType = 'application/octet-stream' } = body;
        if (!fileBase64 || !storageKey) {
          return res.status(400).json({ error: 'Missing fileBase64 or storageKey' });
        }

        const upRes = await fetch(`${auth.apiUrl}/b2api/v3/b2_get_upload_url`, {
          method: 'POST',
          headers: {
            Authorization: auth.authorizationToken,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({ bucketId: auth.bucketId })
        });

        if (!upRes.ok) {
          throw new Error('Failed to obtain B2 upload target for direct upload');
        }

        const upTarget = await upRes.json();
        const buffer = Buffer.from(fileBase64, 'base64');

        const b2UploadRes = await fetch(upTarget.uploadUrl, {
          method: 'POST',
          headers: {
            Authorization: upTarget.authorizationToken,
            'X-Bz-File-Name': encodeURIComponent(storageKey),
            'Content-Type': mimeType,
            'Content-Length': buffer.length.toString(),
            'X-Bz-Content-Sha1': 'do_not_verify'
          },
          body: buffer
        });

        if (!b2UploadRes.ok) {
          const errData = await b2UploadRes.json().catch(() => ({}));
          throw new Error(errData.message || 'B2 direct upload failed');
        }

        return res.status(200).json({
          success: true,
          storageKey,
          storageProvider: 'backblaze_b2',
          storageBucket: auth.bucketName,
          publicUrl: `${auth.downloadUrl}/file/${auth.bucketName}/${storageKey}`,
          fileSize: buffer.length
        });
      }

      if (action === 'delete') {
        const cleanKey = String(storageKey || '').replace(/^\/+/, '');
        if (!cleanKey) return res.status(400).json({ error: 'Missing storageKey' });
        
        const listRes = await fetch(`${auth.apiUrl}/b2api/v3/b2_list_file_names`, {
          method: 'POST',
          headers: {
            Authorization: auth.authorizationToken,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            bucketId: auth.bucketId,
            startFileName: cleanKey,
            maxFileCount: 10
          })
        });
        if (listRes.ok) {
          const listData = await listRes.json();
          const matches = (listData.files || []).filter(f => f.fileName === cleanKey);
          for (const f of matches) {
            await fetch(`${auth.apiUrl}/b2api/v3/b2_delete_file_version`, {
              method: 'POST',
              headers: {
                Authorization: auth.authorizationToken,
                'Content-Type': 'application/json'
              },
              body: JSON.stringify({ fileId: f.fileId, fileName: f.fileName })
            });
          }
        }
        return res.status(200).json({ success: true, message: 'Backblaze B2 object deleted successfully' });
      }

      return res.status(400).json({ error: `Unsupported storage action: ${action}` });
    }

    if (route === '/api/delete' && method === 'POST') {
      const body = await parseRequestBody(req);
      const adminSession = requireAdminSession(req, fullUrl, body);
      if (!adminSession) {
        return res.status(401).json({ error: 'Unauthorized: Administrator session required to delete storage objects.' });
      }
      if (!hasAdminScope(adminSession, ['student_portal', 'portal', 'portal_admin', 'upskill_admin', 'upskill'])) {
        return res.status(403).json({ error: 'Forbidden: Portal or Upskill Admin privileges required to delete storage objects.' });
      }
      const cleanKey = sanitizeStorageKey(body.storageKey);
      if (!cleanKey) return res.status(400).json({ error: 'Invalid or missing storageKey' });
      const auth = await getB2AuthTokens();

      const listRes = await fetch(`${auth.apiUrl}/b2api/v3/b2_list_file_names`, {
        method: 'POST',
        headers: {
          Authorization: auth.authorizationToken,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          bucketId: auth.bucketId,
          startFileName: cleanKey,
          maxFileCount: 10
        })
      });
      if (listRes.ok) {
        const listData = await listRes.json();
        const matches = (listData.files || []).filter(f => f.fileName === cleanKey);
        for (const f of matches) {
          await fetch(`${auth.apiUrl}/b2api/v3/b2_delete_file_version`, {
            method: 'POST',
            headers: {
              Authorization: auth.authorizationToken,
              'Content-Type': 'application/json'
            },
            body: JSON.stringify({ fileId: f.fileId, fileName: f.fileName })
          });
        }
      }
      return res.status(200).json({ success: true, message: 'Backblaze B2 object deleted successfully' });
    }

    // =========================================================================
    // 5. RESEND TRANSACTIONAL EMAIL DELIVERY (/api/email/send, /api/email/health)
    // =========================================================================

    if (route === '/api/email/health' && method === 'GET') {
      const config = getEmailConfig();
      const adminSession = requireAdminSession(req, fullUrl);
      if (!adminSession) {
        return res.status(200).json({
          status: 'healthy',
          ready: config.resend.isConfigured
        });
      }
      return res.status(200).json({
        status: 'healthy',
        provider: config.activeProvider,
        resendConfigured: config.resend.isConfigured,
        senderEmail: config.resend.fromEmail,
        senderName: config.resend.fromName,
        replyTo: config.resend.replyTo || null,
        replyToConfigured: config.resend.isReplyToConfigured
      });
    }

    if (route === '/api/email/send' && method === 'POST') {
      const body = await parseRequestBody(req);
      const adminSession = requireAdminSession(req, fullUrl, body);
      if (!adminSession) {
        return res.status(401).json({ success: false, error: 'Unauthorized: Administrator session required to send emails via this endpoint.' });
      }
      if (!hasAdminScope(adminSession, ['student_portal', 'portal', 'portal_admin', 'main_website', 'website', 'cms'])) {
        return res.status(403).json({ success: false, error: 'Forbidden: Insufficient admin scope to send emails.' });
      }
      const recipient = body.to || (Array.isArray(body.to) ? body.to[0] : '');
      const clientIp = req.headers['x-forwarded-for'] || req.socket?.remoteAddress || 'unknown';

      // 1. Abuse prevention: distributed rate limiting per recipient & IP (with in-memory fallback)
      const rateLimitCheck = await checkDistributedRateLimit({ email: recipient, ip: clientIp, supabaseClient: supabase });
      if (!rateLimitCheck.allowed) {
        return res.status(429).json({
          success: false,
          error: rateLimitCheck.error || 'Too many email requests. Please wait before retrying.',
          retryAfterSeconds: rateLimitCheck.retryAfterSeconds
        });
      }

      // 2. Dispatch email via Resend production layer
      const result = await dispatchEmail(body);

      // 3. Record rate limit tracker on send attempt (for in-memory fallback)
      if (rateLimitCheck.source !== 'distributed') {
        recordServerEmailRequest({ email: recipient, ip: clientIp });
      }

      if (result.success) {
        return res.status(200).json(result);
      } else {
        const statusCode = result.code === 'RESEND_DELIVERY_FAILED' ? 502 : 400;
        return res.status(statusCode).json(result);
      }
    }

    // =========================================================================
    // 5B. HACKATHON REGISTRATION EMAIL DISPATCH (/api/hackathons/register)
    // =========================================================================
    if (route === '/api/hackathons/register' && method === 'POST') {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      try {
        const body = await parseRequestBody(req);
        const clientIp = req.headers['x-forwarded-for'] || req.socket?.remoteAddress || 'unknown';
        const rateCheck = await checkDistributedRateLimit({ email: body.leadEmail || '', ip: clientIp, supabaseClient: supabase });
        if (!rateCheck.allowed) {
          return res.status(429).json({ success: false, error: rateCheck.error || 'Too many submissions. Please wait before retrying.' });
        }
        if (rateCheck.source !== 'distributed') {
          recordServerEmailRequest({ email: body.leadEmail || '', ip: clientIp });
        }
        const recipient = process.env.HACKATHON_NOTIFICATION_EMAIL || 'ict.nacosfuto@gmail.com';
        const safeHackathonPayload = {
          teamName: String(body.teamName || '').slice(0, 120),
          leadName: String(body.leadName || '').slice(0, 120),
          leadEmail: String(body.leadEmail || '').trim().slice(0, 200),
          leadPhone: String(body.leadPhone || '').slice(0, 40),
          leadRegNumber: String(body.leadRegNumber || '').slice(0, 40),
          department: String(body.department || '').slice(0, 120),
          level: String(body.level || '').slice(0, 20),
          track: String(body.track || '').slice(0, 120),
          projectTitle: String(body.projectTitle || '').slice(0, 200),
          projectDescription: String(body.projectDescription || '').slice(0, 2000),
          members: Array.isArray(body.members) ? body.members.slice(0, 10) : [],
          teamSize: Number(body.teamSize) || 1
        };

        // 1. Send clean, minimal notification to Directorate of ICT
        const emailResult = await dispatchEmail({
          ...safeHackathonPayload,
          type: 'hackathon_registration',
          to: recipient,
          replyTo: safeHackathonPayload.leadEmail || recipient
        });

        // 2. Send clean, minimal receipt confirmation to the applicant lead
        if (safeHackathonPayload.leadEmail && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(safeHackathonPayload.leadEmail)) {
          try {
            await dispatchEmail({
              ...safeHackathonPayload,
              type: 'hackathon_confirmation',
              to: safeHackathonPayload.leadEmail,
              replyTo: recipient
            });
          } catch (confirmErr) {
            console.warn('[Hackathon Applicant Confirmation Notice]:', confirmErr.message);
          }
        }

        return res.status(200).json({ success: true, message: 'Registration submitted successfully', emailResult });
      } catch (err) {
        console.error('[Hackathon Registration Email Error]:', err);
        const isProd = process.env.NODE_ENV === 'production' || process.env.VERCEL_ENV === 'production';
        return res.status(500).json({ success: false, error: isProd ? 'Unable to submit registration right now.' : err.message });
      }
    }

    // =========================================================================
    // 5B-2. HACKATHON STUDENT ELIGIBILITY VERIFICATION (/api/hackathons/verify-student)
    // =========================================================================
    if (route === '/api/hackathons/verify-student' && method === 'POST') {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      try {
        const body = await parseRequestBody(req);
        const result = await handleVerifyHackathonStudent(body);
        if (result.success) {
          return res.status(200).json(result);
        } else {
          return res.status(400).json(result);
        }
      } catch (err) {
        console.error('[Hackathon Verify Student Error]:', err);
        const isProd = process.env.NODE_ENV === 'production' || process.env.VERCEL_ENV === 'production';
        return res.status(500).json({ success: false, error: isProd ? 'Unable to verify student eligibility right now.' : err.message });
      }
    }

    // =========================================================================
    // 5c. PUBLIC CONTACT FORM SUBMISSION (/api/contact)
    // =========================================================================
    if (route === '/api/contact' && method === 'POST') {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      try {
        const body = await parseRequestBody(req);
        const clientIp = req.headers['x-forwarded-for'] || req.socket?.remoteAddress || 'unknown';
        const name = String(body.name || body.fullName || 'Website Visitor').slice(0, 120);
        const email = String(body.email || '').trim().slice(0, 200);
        const phone = String(body.phone || '').slice(0, 40);
        const subject = String(body.subject || 'Website General Enquiry').slice(0, 200);
        const message = String(body.message || '').slice(0, 4000);

        if (!email || !message) {
          return res.status(400).json({ success: false, error: 'Email and message are required fields' });
        }

        const rateCheck = await checkDistributedRateLimit({ email, ip: clientIp, supabaseClient: supabase });
        if (!rateCheck.allowed) {
          return res.status(429).json({ success: false, error: rateCheck.error || 'Too many enquiries. Please wait before retrying.' });
        }
        if (rateCheck.source !== 'distributed') {
          recordServerEmailRequest({ email, ip: clientIp });
        }

        const contactRecipient = process.env.CONTACT_NOTIFICATION_EMAIL || 'hello@nacosfuto.com.ng';
        const emailResult = await dispatchEmail({
          to: contactRecipient,
          subject,
          replyTo: email,
          type: 'contact_enquiry',
          name,
          email,
          phone,
          message
        });

        if (!emailResult || emailResult.success === false) {
          console.error('[Contact Form Email Delivery Failed]:', emailResult?.error || 'Unknown delivery error');
          const isProd = process.env.NODE_ENV === 'production' || process.env.VERCEL_ENV === 'production';
          return res.status(502).json({
            success: false,
            error: isProd ? 'Failed to deliver enquiry email. Please try again.' : (emailResult?.error || 'Email delivery failed')
          });
        }

        return res.status(200).json({
          success: true,
          message: 'Your enquiry has been received successfully. We will get back to you shortly.',
          emailResult
        });
      } catch (contactErr) {
        console.error('[Contact Form Email Error]:', contactErr);
        const isProd = process.env.NODE_ENV === 'production' || process.env.VERCEL_ENV === 'production';
        return res.status(500).json({ success: false, error: isProd ? 'Failed to send enquiry.' : (contactErr.message || 'Failed to send enquiry') });
      }
    }

    // =========================================================================
    // 5D. NDPA 2023 DATA SUBJECT REQUEST (/api/privacy/data-request) (SEC-12)
    // =========================================================================
    if (route === '/api/privacy/data-request' && method === 'POST') {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      try {
        const body = await parseRequestBody(req);
        const studentSession = extractStudentSession(req, body);
        if (!studentSession) {
          return res.status(401).json({ success: false, error: 'Unauthorized: Valid student session required to submit a data-protection request.' });
        }
        const allowedTypes = new Set(['access', 'correction', 'deletion', 'export']);
        const requestType = String(body.requestType || '').trim().toLowerCase();
        if (!allowedTypes.has(requestType)) {
          return res.status(400).json({ success: false, error: 'Valid requestType is required (access, correction, deletion, or export).' });
        }
        const details = String(body.details || '').trim().slice(0, 2000);
        const clientIp = req.headers['x-forwarded-for'] || req.socket?.remoteAddress || 'unknown';
        const rateCheck = await checkDistributedRateLimit({
          email: `ndpa:${studentSession.regNo || studentSession.sub}`,
          ip: clientIp,
          supabaseClient: supabase,
          windowSeconds: 3600,
          maxRequests: 3
        });
        if (!rateCheck.allowed) {
          return res.status(429).json({ success: false, error: 'Too many data requests. Please wait before submitting another request.' });
        }
        const recipient = process.env.PRIVACY_CONTACT_EMAIL || process.env.CONTACT_NOTIFICATION_EMAIL || 'hello@nacosfuto.com.ng';
        let persistedId = null;
        if (supabase) {
          const { data: savedReq, error: persistErr } = await supabase
            .from('privacy_data_requests')
            .insert({
              student_id: studentSession.sub || null,
              registration_number: studentSession.regNo || null,
              request_type: requestType,
              details: details || null,
              status: 'pending'
            })
            .select('id')
            .maybeSingle();
          if (persistErr) {
            console.error('[NDPA Data Request Persist Error]:', persistErr.message);
          } else {
            persistedId = savedReq?.id || null;
          }
        }

        const emailResult = await dispatchEmail({
          to: recipient,
          subject: `NDPA 2023 Data Request (${requestType.toUpperCase()}) — ${studentSession.regNo || studentSession.sub}`,
          type: 'contact_enquiry',
          name: `Student (${studentSession.regNo || studentSession.sub})`,
          email: recipient,
          phone: '',
          message: `Request ID: ${persistedId || 'not-persisted'}\nRequest Type: ${requestType}\nStudent ID: ${studentSession.sub || 'N/A'}\nRegistration Number: ${studentSession.regNo || 'N/A'}\n\nDetails:\n${details || 'No additional details provided.'}`
        });

        const emailSent = Boolean(emailResult?.success);
        if (!emailSent && !persistedId) {
          return res.status(502).json({
            success: false,
            error: 'Unable to log or deliver your NDPA 2023 data-protection request right now. Please try again later.'
          });
        }

        if (persistedId && supabase) {
          await supabase
            .from('privacy_data_requests')
            .update({ email_dispatched: emailSent, updated_at: new Date().toISOString() })
            .eq('id', persistedId);
        }

        return res.status(200).json({
          success: true,
          requestId: persistedId,
          emailDispatched: emailSent,
          message: 'Your NDPA 2023 data-protection request has been logged for review by the departmental data contact.'
        });
      } catch (privacyErr) {
        console.error('[NDPA Data Request Error]:', privacyErr);
        const isProd = process.env.NODE_ENV === 'production' || process.env.VERCEL_ENV === 'production';
        return res.status(500).json({ success: false, error: isProd ? 'Unable to submit data request right now.' : privacyErr.message });
      }
    }

    // =========================================================================
    // 6. STUDENT AUTH & IDENTITY VERIFICATION SYSTEM (/api/auth/student/*)
    // =========================================================================
    if (route.startsWith('/api/auth/student/')) {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      res.setHeader('X-Content-Type-Options', 'nosniff');

      // Authoritative Server-Side Student Login (works behind locked-down RLS)
      if (route === '/api/auth/student/login' && method === 'POST') {
        const body = await parseRequestBody(req);
        const clientIp = req.headers['x-forwarded-for'] || req.socket?.remoteAddress || null;
        const result = await handleStudentLogin({
          identifier: body.identifier || body.registrationNumber || body.regNo || body.email,
          password: body.password,
          ipAddress: clientIp
        });
        if (result.success && result.sessionToken) {
          setStudentSessionCookie(res, result.sessionToken);
        }
        return res.status(result.statusCode || (result.success ? 200 : 401)).json(result);
      }

      // Student Logout (Clears HttpOnly Session Cookie)
      if (route === '/api/auth/student/logout' && method === 'POST') {
        clearStudentSessionCookie(res);
        return res.status(200).json({ success: true });
      }

      // Signup Step 1: Check registration number against official records
      if (route === '/api/auth/student/signup-step1' && method === 'POST') {
        const body = await parseRequestBody(req);
        const result = await handleSignupStep1(body);
        return res.status(result.success ? 200 : (result.registered ? 409 : 400)).json(result);
      }

      // Signup Step 2: Name verification & contact channel lookup
      if (route === '/api/auth/student/signup-step2' && method === 'POST') {
        const body = await parseRequestBody(req);
        const result = await handleSignupStep2(body);
        return res.status(result.success ? 200 : (result.noVerifiedContact || result.invalidName ? 422 : 400)).json(result);
      }

      // Purpose-Bound OTP Dispatch (Signup, Forgot Password, Step-Up Auth)
      if (route === '/api/auth/student/send-otp' && method === 'POST') {
        const body = await parseRequestBody(req);
        const clientIp = req.headers['x-forwarded-for'] || req.socket?.remoteAddress || null;
        const result = await handleSendOtp({ ...body, ipAddress: clientIp });
        return res.status(result.success ? 201 : 400).json(result);
      }

      // Purpose-Bound OTP Verification (Issues short-lived action token)
      if (route === '/api/auth/student/verify-otp' && method === 'POST') {
        const body = await parseRequestBody(req);
        const result = await handleVerifyOtp(body);
        return res.status(result.success ? 200 : 401).json(result);
      }

      // Signup Step 4: Password creation & account activation
      if (route === '/api/auth/student/complete-signup' && method === 'POST') {
        const body = await parseRequestBody(req);
        const result = await handleCompleteSignup(body);
        return res.status(result.success ? 201 : 400).json(result);
      }

      // Forgot Password Step 1: Registration check
      if (route === '/api/auth/student/forgot-password-step1' && method === 'POST') {
        const body = await parseRequestBody(req);
        const result = await handleForgotPasswordStep1(body);
        return res.status(result.success ? 200 : 400).json(result);
      }

      // Forgot Password Step 2: Name & contact verification
      if (route === '/api/auth/student/forgot-password-step2' && method === 'POST') {
        const body = await parseRequestBody(req);
        const result = await handleForgotPasswordStep2(body);
        return res.status(result.success ? 200 : (result.noVerifiedContact || result.invalidName ? 422 : 400)).json(result);
      }

      // Forgot Password Step 4: Set new password
      if (route === '/api/auth/student/complete-reset-password' && method === 'POST') {
        const body = await parseRequestBody(req);
        const result = await handleCompleteResetPassword(body);
        return res.status(result.success ? 200 : 400).json(result);
      }

      // Sensitive Action Verification (Step-Up Authentication)
      if (route === '/api/auth/student/sensitive-action/request' && method === 'POST') {
        const body = await parseRequestBody(req);
        const result = await handleSensitiveActionRequest(body);
        return res.status(result.success ? 200 : 400).json(result);
      }

      if (route === '/api/auth/student/sensitive-action/verify' && method === 'POST') {
        const body = await parseRequestBody(req);
        const result = await handleSensitiveActionVerify(body);
        return res.status(result.success ? 200 : 401).json(result);
      }

      if (route === '/api/auth/student/sensitive-action/verify-password' && method === 'POST') {
        const body = await parseRequestBody(req);
        const result = await handleSensitiveActionVerifyPassword(body);
        return res.status(result.success ? 200 : 401).json(result);
      }
    }

    // =========================================================================
    // 7. ELECTRA ELECTORAL ACCREDITATION & VOTING ENGINE (/api/electra/*)
    // =========================================================================
    if (route.startsWith('/api/electra/')) {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      res.setHeader('X-Content-Type-Options', 'nosniff');

      // Step 1: Accreditation & Identity Verification (Reg Number + First Name + Last Name)
      if (route === '/api/electra/accredit' && method === 'POST') {
        const body = await parseRequestBody(req);
        const clientIp = req.headers['x-forwarded-for'] || req.socket?.remoteAddress || null;
        const result = await handleElectoralAccreditation({ ...body, ipAddress: clientIp });
        return res.status(result.success ? 200 : (result.rateLimited ? 429 : (result.alreadyVoted ? 409 : 400))).json(result);
      }

      // Step 2: Temporary Email Verification Code Dispatch
      if (route === '/api/electra/send-code' && method === 'POST') {
        const body = await parseRequestBody(req);
        const clientIp = req.headers['x-forwarded-for'] || req.socket?.remoteAddress || null;
        const result = await handleSendElectoralCode({ ...body, ipAddress: clientIp });
        return res.status(result.success ? 200 : (result.cooldown ? 429 : 400)).json(result);
      }

      // Step 3: Single-Use Code Verification & Voting Session Issuance
      if (route === '/api/electra/verify-code' && method === 'POST') {
        const body = await parseRequestBody(req);
        const result = await handleVerifyElectoralCode(body);
        return res.status(result.success ? 200 : 401).json(result);
      }

      // Step 4: Voting Session Status & Cast Votes Lookup
      if (route === '/api/electra/session-status' && method === 'GET') {
        const authHeader = req.headers.authorization || '';
        const token = authHeader.replace(/^Bearer\s+/i, '') || fullUrl.searchParams.get('token');
        const result = await handleGetSessionStatus({ votingSessionToken: token });
        return res.status(result.authenticated ? 200 : 401).json(result);
      }

      // Step 5: Atomic Single-Choice Ballot Submission
      if (route === '/api/electra/vote' && method === 'POST') {
        const body = await parseRequestBody(req);
        const authHeader = req.headers.authorization || '';
        const token = body.votingSessionToken || authHeader.replace(/^Bearer\s+/i, '');
        const result = await handleSubmitElectoralVote({
          votingSessionToken: token,
          selections: body.selections
        });
        return res.status(result.success ? 200 : 400).json(result);
      }

      // Step 6: Authoritative Aggregated Live Results
      if (route === '/api/electra/results' && method === 'GET') {
        const electionId = fullUrl.searchParams.get('electionId') || fullUrl.searchParams.get('election_id');
        const result = await handleGetAuthoritativeResults({ electionId });
        return res.status(200).json(result);
      }
    }

    // =========================================================================
    // 7. CLOUDINARY MEDIA SIGNING & DELETION
    // =========================================================================
    if (route === '/api/cloudinary/sign') {
      if (method === 'OPTIONS') {
        return res.status(200).end();
      }
      if (method === 'POST') {
        const data = await parseRequestBody(req);
        const adminSession = requireAdminSession(req, fullUrl, data);
        if (!adminSession) {
          return res.status(401).json({ error: 'Unauthorized: Administrator session required to sign Cloudinary uploads.' });
        }
        if (!hasAdminScope(adminSession, ['main_website', 'website', 'cms', 'student_portal', 'portal', 'portal_admin', 'upskill_admin', 'upskill', 'electoral_admin', 'electra_admin'])) {
          return res.status(403).json({ error: 'Forbidden: Insufficient admin scope to sign Cloudinary uploads.' });
        }
        const cloudName = process.env.CLOUDINARY_CLOUD_NAME || process.env.VITE_CLOUDINARY_CLOUD_NAME || '';
        const apiKey = process.env.CLOUDINARY_API_KEY || '';
        const apiSecret = process.env.CLOUDINARY_API_SECRET || '';
        if (!cloudName || !apiKey || !apiSecret) {
          return res.status(500).json({ error: 'Cloudinary server credentials are not configured.' });
        }
        const timestamp = Math.round(Date.now() / 1000);
        const paramsToSign = {};
        if (data.folder) {
          const cleanFolder = String(data.folder).replace(/^\/+|\/+$/g, '').trim();
          if (!cleanFolder || cleanFolder.includes('..') || cleanFolder.includes('\\') || !/^[a-zA-Z0-9/_-]+$/.test(cleanFolder)) {
            return res.status(400).json({ error: 'Invalid Cloudinary upload folder.' });
          }
          paramsToSign.folder = cleanFolder;
        }
        if (data.public_id) paramsToSign.public_id = data.public_id;
        if (data.tags) paramsToSign.tags = Array.isArray(data.tags) ? data.tags.join(',') : data.tags;
        paramsToSign.timestamp = timestamp;
        const sorted = Object.keys(paramsToSign).sort().map(k => `${k}=${paramsToSign[k]}`).join('&');
        const signature = crypto.createHash('sha1').update(sorted + apiSecret).digest('hex');
        return res.status(200).json({
          signature,
          timestamp,
          apiKey,
          cloudName,
          folder: paramsToSign.folder,
          public_id: paramsToSign.public_id,
          tags: paramsToSign.tags
        });
      }
    }

    if (route === '/api/cloudinary/delete') {
      if (method === 'OPTIONS') {
        return res.status(200).end();
      }
      if (method !== 'POST') {
        return res.status(405).json({ error: 'Method not allowed' });
      }
      const data = await parseRequestBody(req);
      const adminSession = requireAdminSession(req, fullUrl, data);
      if (!adminSession) {
        return res.status(401).json({ error: 'Unauthorized: Administrator session required to delete media assets.' });
      }
      if (!hasAdminScope(adminSession, ['main_website', 'website', 'cms', 'student_portal', 'portal', 'portal_admin', 'upskill_admin', 'upskill', 'electoral_admin', 'electra_admin'])) {
        return res.status(403).json({ error: 'Forbidden: Insufficient admin scope to delete media assets.' });
      }
      const publicId = String(data.public_id || data.publicId || '').trim();
      if (!publicId || publicId.includes('..') || publicId.includes('\\') || publicId.startsWith('/')) {
        return res.status(400).json({ error: 'Invalid or missing public_id' });
      }
      const cloudName = process.env.CLOUDINARY_CLOUD_NAME || process.env.VITE_CLOUDINARY_CLOUD_NAME || '';
      const apiKey = process.env.CLOUDINARY_API_KEY || '';
      const apiSecret = process.env.CLOUDINARY_API_SECRET || '';
      if (!cloudName || !apiKey || !apiSecret) {
        return res.status(500).json({ error: 'Cloudinary server credentials are not configured.' });
      }
      const timestamp = Math.round(Date.now() / 1000);
      const ALLOWED_RESOURCE_TYPES = new Set(['image', 'video', 'raw']);
      const rawResourceType = String(data.resource_type || data.resourceType || 'image').toLowerCase().trim();
      if (!ALLOWED_RESOURCE_TYPES.has(rawResourceType)) {
        return res.status(400).json({ error: 'Invalid resource_type. Must be image, video, or raw.' });
      }
      const resourceType = rawResourceType;
      const sigBase = `public_id=${publicId}&timestamp=${timestamp}${apiSecret}`;
      const signature = crypto.createHash('sha1').update(sigBase).digest('hex');
      const formBody = new URLSearchParams({ public_id: publicId, api_key: apiKey, timestamp: String(timestamp), signature });
      const destroyRes = await fetch(`https://api.cloudinary.com/v1_1/${cloudName}/${resourceType}/destroy`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: formBody.toString()
      });
      const destroyJson = await destroyRes.json().catch(() => ({}));
      return res.status(destroyRes.ok ? 200 : destroyRes.status).json(destroyJson);
    }

    // =========================================================================
    // 7B. SERVER-SIDE AI CURRICULUM PROXY (/api/ai/generate-curriculum)
    // =========================================================================
    if (route === '/api/ai/generate-curriculum' && method === 'POST') {
      const adminSession = requireAdminSession(req, fullUrl);
      if (!adminSession) {
        return res.status(401).json({ success: false, error: 'Unauthorized: Administrator session required for AI curriculum generation.' });
      }
      if (!hasAdminScope(adminSession, ['upskill_admin', 'upskill', 'student_portal', 'portal', 'portal_admin'])) {
        return res.status(403).json({ success: false, error: 'Forbidden: Upskill or Portal Admin privileges required.' });
      }
      // SEC-06: Distributed rate limiting on Gemini AI curriculum generation (20 req/hour per admin)
      const clientIp = req.headers['x-forwarded-for'] || req.socket?.remoteAddress || 'unknown';
      const aiRateCheck = await checkDistributedRateLimit({
        email: `ai-curriculum:${adminSession.sub || adminSession.email || 'admin'}`,
        ip: clientIp,
        supabaseClient: supabase,
        windowSeconds: 3600,
        maxRequests: 20
      });
      if (!aiRateCheck.allowed) {
        return res.status(429).json({
          success: false,
          error: aiRateCheck.error || 'Too many AI curriculum generation requests. Please wait before retrying.',
          retryAfterSeconds: aiRateCheck.retryAfterSeconds
        });
      }
      const apiKey = process.env.GEMINI_API_KEY || '';
      if (!apiKey) {
        return res.status(503).json({ success: false, error: 'AI service is not configured on the server.' });
      }
      const body = await parseRequestBody(req);
      const { title, description = '', level = 'beginner', tags = [], referenceVideos = '', additionalInfo = '' } = body;
      if (!title || typeof title !== 'string') {
        return res.status(400).json({ success: false, error: 'Course title is required.' });
      }
      const safeTitle = title.slice(0, 200);
      const safeDescription = String(description || '').slice(0, 1500);
      const safeLevel = String(level || 'beginner').slice(0, 40);
      const safeTags = Array.isArray(tags) ? tags.slice(0, 10).map(t => String(t).slice(0, 40)) : [];
      const safeRefs = String(referenceVideos || '').slice(0, 1000);
      const safeInfo = String(additionalInfo || '').slice(0, 1000);
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 15000);
      try {
        const aiRes = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`, {
          method: 'POST',
          signal: controller.signal,
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            systemInstruction: {
              parts: [{ text: 'You generate structured educational course curricula. Return strictly a JSON array of 4-8 objects with keys: title, summary_text, video_url, duration, start_playing_at, order_index.' }]
            },
            contents: [{
              parts: [{ text: `Level: ${safeLevel}\nTitle: ${safeTitle}\nContext: ${safeDescription}\nTags: ${safeTags.join(', ')}\nReference Videos: ${safeRefs}\nAdditional Info: ${safeInfo}` }]
            }],
            generationConfig: {
              responseMimeType: 'application/json',
              maxOutputTokens: 2048
            }
          })
        });
        if (!aiRes.ok) {
          return res.status(502).json({ success: false, error: 'Upstream AI generation failed.' });
        }
        const data = await aiRes.json();
        const text = (data.candidates?.[0]?.content?.parts?.[0]?.text || '[]').replace(/```json/g, '').replace(/```/g, '').trim();
        let topics = [];
        try {
          topics = JSON.parse(text);
        } catch (_) {
          return res.status(502).json({ success: false, error: 'AI returned invalid JSON format.' });
        }
        return res.status(200).json({ success: true, topics });
      } finally {
        clearTimeout(timeoutId);
      }
    }

    // =========================================================================
    // 8. ADMIN STUDENT REGISTRY MANAGEMENT (/api/admin/students/*)
    // =========================================================================
    if (route === '/api/admin/students/delete' && method === 'POST') {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      const body = await parseRequestBody(req);
      const adminSession = requireAdminSession(req, fullUrl, body);
      if (!adminSession) {
        return res.status(401).json({ success: false, error: 'Unauthorized: Administrator session required to delete students.' });
      }
      const scope = String(adminSession.scope || '').toLowerCase();
      const role = String(adminSession.role || '').toLowerCase();
      const isSuper = Boolean(adminSession.is_super_admin || scope === 'super_admin' || scope === 'all' || role === 'super_admin' || role === 'superadmin');
      if (!isSuper && !['student_portal', 'portal', 'portal_admin'].includes(scope) && !['student_portal', 'portal_admin'].includes(role)) {
        return res.status(403).json({ success: false, error: 'Forbidden: Portal Admin or Super Admin privileges required to delete students.' });
      }
      const result = await handleAdminDeleteStudent({ ...body, adminSession });
      return res.status(result.success ? 200 : 400).json(result);
    }

    // =========================================================================
    // 9. AUTHORITATIVE ADMIN AUTH & MANAGEMENT (/api/admin/auth/*, /api/admin/users/*)
    // =========================================================================
    if (route.startsWith('/api/admin/auth/') || route.startsWith('/api/admin/users')) {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      res.setHeader('X-Content-Type-Options', 'nosniff');

      // Helper to extract Bearer token from headers or body/query
      const authHeader = req.headers.authorization || '';
      const bearerToken = authHeader.replace(/^Bearer\s+/i, '').trim();

      // 9a. Database-Backed Admin Login
      if (route === '/api/admin/auth/login' && method === 'POST') {
        const body = await parseRequestBody(req);
        const clientIp = req.headers['x-forwarded-for'] || req.socket?.remoteAddress || null;
        const result = await handleAdminLogin({ ...body, ipAddress: clientIp });
        if (result.success && (result.token || result.session?.token)) {
          setAdminSessionCookie(res, result.token || result.session.token);
        }
        return res.status(result.success ? 200 : (result.statusCode || 401)).json(result);
      }

      // 9a-2. Admin Logout (Clears HttpOnly Session Cookie)
      if (route === '/api/admin/auth/logout' && method === 'POST') {
        clearAdminSessionCookie(res);
        return res.status(200).json({ success: true });
      }

      // 9b. Verify Admin Session (checks 1-hour expiration & live database status)
      if ((route === '/api/admin/auth/verify-session' || route === '/api/admin/auth/me') && (method === 'GET' || method === 'POST')) {
        const body = method === 'POST' ? await parseRequestBody(req) : {};
        const token = extractAdminToken(req, fullUrl, body);
        const result = await handleVerifyAdminSession({ token });
        return res.status(result.valid ? 200 : 401).json(result);
      }

      // 9c. Admin Forgot Password (Request OTP via Resend)
      if (route === '/api/admin/auth/forgot-password' && method === 'POST') {
        const body = await parseRequestBody(req);
        const clientIp = req.headers['x-forwarded-for'] || req.socket?.remoteAddress || null;
        const result = await handleAdminForgotPassword({ ...body, ipAddress: clientIp });
        return res.status(result.success ? 200 : 400).json(result);
      }

      // 9d. Admin Reset Password (Verify OTP & Set New Password)
      if (route === '/api/admin/auth/reset-password' && method === 'POST') {
        const body = await parseRequestBody(req);
        const result = await handleAdminResetPassword(body);
        return res.status(result.success ? 200 : 400).json(result);
      }

      // 9d-2. Admin Request Access Code OTP (Direct OTP authentication via Resend)
      if (route === '/api/admin/auth/request-otp' && method === 'POST') {
        const body = await parseRequestBody(req);
        const clientIp = req.headers['x-forwarded-for'] || req.socket?.remoteAddress || null;
        const result = await handleAdminRequestAccessOtp({ ...body, ipAddress: clientIp });
        return res.status(result.success ? 200 : 400).json(result);
      }

      // 9d-3. Admin Verify Access Code OTP (Verify OTP & Issue Session)
      if (route === '/api/admin/auth/verify-otp' && method === 'POST') {
        const body = await parseRequestBody(req);
        const result = await handleAdminVerifyAccessOtp(body);
        if (result.success && (result.token || result.session?.token)) {
          setAdminSessionCookie(res, result.token || result.session.token);
        }
        return res.status(result.success ? 200 : 400).json(result);
      }

      // 9e. Get All Admin Users (Super Admin Only)
      if (route === '/api/admin/users' && method === 'GET') {
        const token = extractAdminToken(req, fullUrl);
        const requesterEmail = fullUrl.searchParams.get('requesterEmail') || fullUrl.searchParams.get('email');
        const result = await handleGetAdminUsers({ token, requesterEmail });
        return res.status(result.success ? 200 : 403).json(result);
      }

      // 9f. Create New Administrator (Super Admin Only - dispatches welcome email)
      if ((route === '/api/admin/users' || route === '/api/admin/users/create') && method === 'POST') {
        const body = await parseRequestBody(req);
        const token = extractAdminToken(req, fullUrl, body);
        const requesterEmail = body.requesterEmail || body.requester_email;
        const originUrl = req.headers.origin || `http://${req.headers.host || 'localhost:5173'}`;
        const result = await handleCreateAdminUser({
          token,
          requesterEmail,
          email: body.email,
          fullName: body.fullName || body.full_name,
          role: body.role,
          scope: body.scope,
          assignedLevel: body.assignedLevel || body.assigned_level,
          permissions: body.permissions,
          initialPassword: body.initialPassword || body.password,
          password: body.password || body.initialPassword,
          originUrl
        });
        return res.status(result.success ? 201 : 400).json(result);
      }

      // 9g. Suspend or Reactivate Administrator (Super Admin Only)
      if (route === '/api/admin/users/status' && method === 'POST') {
        const body = await parseRequestBody(req);
        const token = extractAdminToken(req, fullUrl, body);
        const requesterEmail = body.requesterEmail || body.requester_email;
        const result = await handleUpdateAdminStatus({
          token,
          requesterEmail,
          adminId: body.adminId || body.admin_id,
          isActive: body.isActive !== undefined ? body.isActive : body.is_active
        });
        return res.status(result.success ? 200 : 400).json(result);
      }

      // 9g-2. Update Administrator Permissions & Scopes (Super Admin Only)
      if (route === '/api/admin/users/permissions' && method === 'POST') {
        const body = await parseRequestBody(req);
        const token = extractAdminToken(req, fullUrl, body);
        const requesterEmail = body.requesterEmail || body.requester_email;
        const result = await handleUpdateAdminPermissions({
          token,
          requesterEmail,
          adminId: body.adminId || body.admin_id,
          permissions: body.permissions,
          scope: body.scope,
          role: body.role,
          assignedLevel: body.assignedLevel || body.assigned_level
        });
        return res.status(result.success ? 200 : 400).json(result);
      }

      // 9h. Delete Administrator (Super Admin Only - with safeguards)
      if (route === '/api/admin/users/delete' && (method === 'POST' || method === 'DELETE')) {
        const body = await parseRequestBody(req);
        const token = extractAdminToken(req, fullUrl, body);
        const requesterEmail = body.requesterEmail || body.requester_email || fullUrl.searchParams.get('requesterEmail');
        const adminId = body.adminId || body.admin_id || fullUrl.searchParams.get('adminId');
        const result = await handleDeleteAdminUser({ token, requesterEmail, adminId });
        return res.status(result.success ? 200 : 400).json(result);
      }

      // 9i. Resend Admin Invitation / Scope Email
      if (route === '/api/admin/users/resend-invite' && method === 'POST') {
        const body = await parseRequestBody(req);
        const token = extractAdminToken(req, fullUrl, body);
        const requesterEmail = body.requesterEmail || body.requester_email;
        const originUrl = req.headers.origin || `http://${req.headers.host || 'localhost:5173'}`;
        const result = await handleResendAdminInvite({
          token,
          requesterEmail,
          adminId: body.adminId || body.admin_id,
          originUrl
        });
        return res.status(result.success ? 200 : 400).json(result);
      }
    }

    // 9A. Delete Election Year & Cascade Purge (Super Admin & Electoral Admin)
    if (route === '/api/admin/electra/delete-election' && method === 'POST') {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      const body = await parseRequestBody(req);
      const token = extractAdminToken(req, fullUrl, body);
      const result = await handleAdminDeleteElection({
        token,
        electionId: body.electionId || body.id,
        sessionName: body.sessionName || body.session
      });
      return res.status(result.success ? 200 : (result.error?.includes('Unauthorized') ? 403 : 400)).json(result);
    }

    // =========================================================================
    // 9B. AUTHENTICATED MINIMAL-EGRESS ADMIN DB PROXY (/api/admin/db)
    // Allows admin dashboards to manage records from their UI after RLS lockdown
    // while strictly enforcing explicit columns, row limits, and admin scopes.
    // =========================================================================
    if (route === '/api/admin/db' && method === 'POST') {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      const body = await parseRequestBody(req);
      const adminSession = requireAdminSession(req, fullUrl, body);
      if (!adminSession) {
        return res.status(401).json({ success: false, error: 'Unauthorized: Administrator session required.' });
      }
      if (!supabase) {
        return res.status(503).json({ success: false, error: 'Database client unavailable.' });
      }

      const TABLE_SCOPES = {
        // Public-read CMS / Website tables
        announcements: ['main_website', 'website', 'cms', 'student_portal', 'portal', 'portal_admin'],
        website_events: ['main_website', 'website', 'cms'],
        events: ['main_website', 'website', 'cms'],
        website_gallery: ['main_website', 'website', 'cms'],
        gallery_items: ['main_website', 'website', 'cms'],
        media_assets: ['main_website', 'website', 'cms', 'student_portal', 'portal'],
        website_hero_slides: ['main_website', 'website', 'cms'],
        website_homepage_content: ['main_website', 'website', 'cms'],
        news_articles: ['main_website', 'website', 'cms'],
        department_administration: ['main_website', 'website', 'cms'],
        nacos_executives: ['main_website', 'website', 'cms'],
        nacos_executives_settings: ['main_website', 'website', 'cms'],
        yellow_pages: ['main_website', 'website', 'cms'],
        // Portal & Academic tables
        courses: ['student_portal', 'portal'],
        resource_categories: ['student_portal', 'portal', 'main_website', 'website', 'cms'],
        resources: ['student_portal', 'portal', 'main_website', 'website', 'cms'],
        academic_settings: ['student_portal', 'portal'],
        verified_students: ['student_portal', 'portal'],
        profiles: ['student_portal', 'portal'],
        id_card_applications: ['student_portal', 'portal'],
        id_card_settings: ['student_portal', 'portal', 'portal_admin', 'main_website', 'website', 'cms', 'electoral_admin', 'electra_admin', 'electra', 'upskill_admin', 'upskill'],
        results: ['student_portal', 'portal'],
        student_results: ['student_portal', 'portal'],
        departmental_dues: ['student_portal', 'portal'],
        dues_payments: ['student_portal', 'portal'],
        payment_fees: ['student_portal', 'portal'],
        payments: ['student_portal', 'portal'],
        payment_notifications: ['student_portal', 'portal'],
        account_recovery_requests: ['student_portal', 'portal'],
        resource_downloads: ['student_portal', 'portal'],
        resource_views: ['student_portal', 'portal'],
        // Electra tables
        electra_elections: ['electoral_admin', 'electra_admin', 'electra'],
        electra_positions: ['electoral_admin', 'electra_admin', 'electra'],
        electra_candidates: ['electoral_admin', 'electra_admin', 'electra'],
        electra_news: ['electoral_admin', 'electra_admin', 'electra'],
        electra_accreditations: ['electoral_admin', 'electra_admin', 'electra'],
        electra_election_results: ['electoral_admin', 'electra_admin', 'electra'],
        // Normalized ADR-002 Wave 2 tables (Upskill & Admin Notifications)
        upskill_courses: ['upskill_admin', 'upskill', 'student_portal', 'portal', 'portal_admin'],
        upskill_topics: ['upskill_admin', 'upskill', 'student_portal', 'portal', 'portal_admin'],
        upskill_enrollments: ['upskill_admin', 'upskill', 'student_portal', 'portal', 'portal_admin'],
        upskill_creator_applications: ['upskill_admin', 'upskill', 'student_portal', 'portal', 'portal_admin'],
        admin_notifications: ['super_admin', 'main_website', 'website', 'cms', 'student_portal', 'portal', 'portal_admin', 'upskill_admin', 'upskill', 'electoral_admin', 'electra_admin', 'electra'],
        // Audit / Admin tables
        admin_audit_logs: ['super_admin', 'main_website', 'website', 'cms', 'student_portal', 'portal', 'electoral_admin', 'electra_admin', 'electra'],
        audit_logs: ['super_admin']
      };

      const { table, action = 'select', columns, filters = [], ops = [], payload, options = {}, orderBy, limit = 100, offset = 0 } = body;
      if (!table || !Object.prototype.hasOwnProperty.call(TABLE_SCOPES, table)) {
        return res.status(403).json({ success: false, error: 'Table access not permitted.' });
      }
      const adminScope = String(adminSession.scope || '').toLowerCase();
      const adminRole = String(adminSession.role || '').toLowerCase();
      const isSuper = Boolean(adminSession.is_super_admin || adminScope === 'super_admin' || adminScope === 'all' || adminRole === 'super_admin' || adminRole === 'superadmin');
      const allowedScopes = TABLE_SCOPES[table];
      if (!isSuper && !allowedScopes.includes(adminScope) && !allowedScopes.includes(adminRole)) {
        return res.status(403).json({ success: false, error: `Forbidden: scope '${adminScope || adminRole}' cannot access '${table}'.` });
      }

      // Make audit tables strictly append-only (no update/delete; read restricted to super_admin)
      if (table === 'admin_audit_logs' || table === 'audit_logs') {
        if (action === 'update' || action === 'upsert' || action === 'delete') {
          return res.status(403).json({ success: false, error: 'Forbidden: Audit logs are append-only and cannot be modified or deleted.' });
        }
        if (action === 'select' && !isSuper) {
          return res.status(403).json({ success: false, error: 'Forbidden: Super Admin privileges required to read audit logs.' });
        }
      }

      // Enforce row-level namespace isolation on the shared id_card_settings table for non-super-admins
      if (table === 'id_card_settings' && !isSuper) {
        const isAllowedSettingsKey = (rawId) => {
          const id = String(rawId || '').trim().toLowerCase();
          if (!id) return false;
          if (['electoral_admin', 'electra_admin', 'electra'].includes(adminScope) || ['electoral_admin', 'electra_admin'].includes(adminRole)) {
            return id.startsWith('store_electra_') || id === 'store_election_settings';
          }
          if (['upskill_admin', 'upskill'].includes(adminScope) || ['upskill_admin', 'upskill'].includes(adminRole)) {
            return id.startsWith('store_upskill_') || id.startsWith('upskill_');
          }
          if (['student_portal', 'portal', 'portal_admin'].includes(adminScope) || ['student_portal', 'portal_admin'].includes(adminRole)) {
            return !id.startsWith('store_electra_') && !id.startsWith('store_upskill_');
          }
          if (['main_website', 'website', 'cms'].includes(adminScope) || ['main_website', 'website', 'cms'].includes(adminRole)) {
            const cmsAllowed = new Set([
              'store_homepage_content',
              'store_homepage_cms',
              'store_hero_slides',
              'store_events',
              'store_yellow_pages',
              'store_campus_clubs',
              'store_administration',
              'store_course_folders',
              'store_nacos_executives',
              'store_executives',
              'store_executives_settings',
              'store_gallery',
              'store_news',
              'store_notices',
              'store_spiritual_life',
              'store_alumni'
            ]);
            return cmsAllowed.has(id);
          }
          return false;
        };

        if (action === 'insert' || action === 'upsert') {
          const rows = Array.isArray(payload) ? payload : (payload ? [payload] : []);
          if (rows.length === 0 || rows.some(r => !isAllowedSettingsKey(r?.id))) {
            return res.status(403).json({ success: false, error: `Forbidden: scope '${adminScope || adminRole}' cannot write requested id_card_settings row key(s).` });
          }
        } else if (action === 'update' || action === 'delete' || action === 'select') {
          const idFilterValues = [];
          for (const f of (Array.isArray(filters) ? filters : [])) {
            if (f?.column === 'id') {
              if (f.op === 'in' && Array.isArray(f.value)) idFilterValues.push(...f.value);
              else if (f.op === 'eq' || !f.op) idFilterValues.push(f.value);
            }
          }
          for (const step of (Array.isArray(ops) ? ops : [])) {
            if (step?.op === 'eq' && step.args?.[0] === 'id') idFilterValues.push(step.args[1]);
            else if (step?.op === 'in' && step.args?.[0] === 'id' && Array.isArray(step.args[1])) idFilterValues.push(...step.args[1]);
          }
          if (idFilterValues.length === 0 || idFilterValues.some(v => !isAllowedSettingsKey(v))) {
            return res.status(403).json({ success: false, error: `Forbidden: scope '${adminScope || adminRole}' must target its own authorized id_card_settings key(s).` });
          }
        }
      }

      // Block overwriting credential/privilege fields through the generic DB proxy
      const FORBIDDEN_WRITE_FIELDS = new Set(['password_hash', 'password_salt', 'salt', 'is_super_admin']);
      const checkPayloadFields = (obj) => {
        if (!obj || typeof obj !== 'object') return false;
        const rows = Array.isArray(obj) ? obj : [obj];
        for (const r of rows) {
          if (!r || typeof r !== 'object') continue;
          for (const k of Object.keys(r)) {
            if (FORBIDDEN_WRITE_FIELDS.has(k.toLowerCase())) return true;
          }
        }
        return false;
      };
      if ((action === 'insert' || action === 'update' || action === 'upsert') && checkPayloadFields(payload)) {
        return res.status(403).json({ success: false, error: 'Forbidden: Protected credential or privilege fields cannot be written via /api/admin/db.' });
      }

      // Wire optimistic concurrency control RPC for id_card_settings JSON stores when expectedVersion is supplied
      if (table === 'id_card_settings' && (action === 'upsert' || action === 'update') && payload && !Array.isArray(payload)) {
        const expectedVersion = body.expectedVersion ?? payload.expected_version ?? null;
        const storeId = payload.id || (Array.isArray(filters) ? filters.find(f => f?.column === 'id')?.value : null);
        if (expectedVersion !== null && storeId && typeof payload.academic_session === 'string' && typeof supabase.rpc === 'function') {
          const { data: rpcRes, error: rpcErr } = await supabase.rpc('upsert_store_with_version', {
            p_id: String(storeId),
            p_academic_session: payload.academic_session,
            p_expected_version: Number(expectedVersion)
          });
          if (!rpcErr && rpcRes) {
            if (rpcRes.conflict) {
              return res.status(409).json({
                success: false,
                conflict: true,
                currentVersion: rpcRes.current_version,
                error: rpcRes.error || 'Concurrent modification detected. Reload the latest data and retry.'
              });
            }
            if (rpcRes.ok) {
              return res.status(200).json({ success: true, data: [{ id: storeId, version: rpcRes.version, updated_at: rpcRes.updated_at }], version: rpcRes.version });
            }
          }
        }
      }

      // Enforce zero wildcard select('*') and bounded egress
      const safeLimit = Math.min(Math.max(Number(limit) || 500, 1), 1000);
      const safeOffset = Math.max(Number(offset) || 0, 0);
      const selectOpts = options && typeof options === 'object' ? options : undefined;

      let query;
      if (action === 'select') {
        if (!isSafeColumnList(columns)) {
          return res.status(400).json({ success: false, error: 'Explicit safe column list is required (wildcard *, embedding, and password_hash are forbidden).' });
        }
        query = supabase.from(table).select(columns, selectOpts);
        if (!selectOpts?.head) {
          query = query.range(safeOffset, safeOffset + safeLimit - 1);
        }
      } else if (action === 'insert') {
        if (!payload || typeof payload !== 'object') {
          return res.status(400).json({ success: false, error: 'Insert payload required.' });
        }
        query = supabase.from(table).insert(payload, options && typeof options === 'object' ? options : undefined);
        if (columns !== undefined && columns !== null) {
          if (!isSafeColumnList(columns)) {
            return res.status(400).json({ success: false, error: 'Explicit safe column list is required (wildcard *, embedding, and password_hash are forbidden).' });
          }
          query = query.select(columns);
        }
      } else if (action === 'update') {
        if (!payload || typeof payload !== 'object') {
          return res.status(400).json({ success: false, error: 'Update payload required.' });
        }
        const hasFilter = (Array.isArray(filters) && filters.length > 0) ||
          (Array.isArray(ops) && ops.some(o => ['eq', 'neq', 'gt', 'gte', 'lt', 'lte', 'like', 'ilike', 'in', 'is', 'or'].includes(o?.op)));
        if (!hasFilter) {
          return res.status(400).json({ success: false, error: 'Update requires at least one explicit filter.' });
        }
        query = supabase.from(table).update(payload, options && typeof options === 'object' ? options : undefined);
      } else if (action === 'upsert') {
        if (!payload || typeof payload !== 'object') {
          return res.status(400).json({ success: false, error: 'Upsert payload required.' });
        }
        query = supabase.from(table).upsert(payload, options && typeof options === 'object' ? options : undefined);
        if (columns !== undefined && columns !== null) {
          if (!isSafeColumnList(columns)) {
            return res.status(400).json({ success: false, error: 'Explicit safe column list is required (wildcard *, embedding, and password_hash are forbidden).' });
          }
          query = query.select(columns);
        }
      } else if (action === 'delete') {
        const hasFilter = (Array.isArray(filters) && filters.length > 0) ||
          (Array.isArray(ops) && ops.some(o => ['eq', 'neq', 'gt', 'gte', 'lt', 'lte', 'like', 'ilike', 'in', 'is', 'or'].includes(o?.op)));
        if (!hasFilter) {
          return res.status(400).json({ success: false, error: 'Delete requires at least one explicit filter.' });
        }
        query = supabase.from(table).delete(options && typeof options === 'object' ? options : undefined);
      } else {
        return res.status(400).json({ success: false, error: `Unsupported action: ${action}` });
      }

      // Apply legacy filters array
      let appliedFilters = 0;
      for (const f of filters) {
        if (!f || !f.column || f.value === undefined) continue;
        const op = f.op || 'eq';
        if (op === 'eq') { query = query.eq(f.column, f.value); appliedFilters++; }
        else if (op === 'neq') { query = query.neq(f.column, f.value); appliedFilters++; }
        else if (op === 'ilike') { query = query.ilike(f.column, f.value); appliedFilters++; }
        else if (op === 'in' && Array.isArray(f.value)) { query = query.in(f.column, f.value); appliedFilters++; }
      }

      // Apply chained PostgREST ops array from createSupabaseAdminWriteProxy
      const SAFE_OPS = new Set(['eq', 'neq', 'gt', 'gte', 'lt', 'lte', 'like', 'ilike', 'in', 'is', 'or', 'order', 'limit', 'range', 'select', 'single', 'maybeSingle']);
      const FILTER_OPS = new Set(['eq', 'neq', 'gt', 'gte', 'lt', 'lte', 'like', 'ilike', 'in', 'is', 'or']);
      if (Array.isArray(ops)) {
        for (const step of ops) {
          if (!step || !SAFE_OPS.has(step.op)) continue;
          const args = Array.isArray(step.args) ? step.args : [];
          if (step.op === 'select') {
            const cols = args[0];
            if (cols !== undefined && !isSafeColumnList(cols)) {
              return res.status(400).json({ success: false, error: 'Wildcard *, embedding, and password_hash are forbidden in select().' });
            }
            query = query.select(...args);
          } else if (step.op === 'limit') {
            const requestedLimit = Math.min(Math.max(Number(args[0]) || 500, 1), 1000);
            query = query.limit(requestedLimit);
          } else if (step.op === 'range') {
            const from = Math.max(Number(args[0]) || 0, 0);
            const to = Math.min(Math.max(Number(args[1]) || from + 499, from), from + 999);
            query = query.range(from, to);
          } else if (step.op === 'or') {
            const expr = String(args[0] || '');
            if (/password_hash|password_salt|is_super_admin/i.test(expr)) {
              return res.status(400).json({ success: false, error: 'Protected fields are forbidden in or() filters.' });
            }
            query = query.or(...args);
            appliedFilters++;
          } else {
            query = query[step.op](...args);
            if (FILTER_OPS.has(step.op)) appliedFilters++;
          }
        }
      }
      if ((action === 'update' || action === 'delete') && appliedFilters === 0) {
        return res.status(400).json({ success: false, error: `${action} requires at least one valid applied filter.` });
      }

      if (action === 'select' && orderBy?.column) {
        query = query.order(orderBy.column, { ascending: Boolean(orderBy.ascending) });
      }

      const { data, error, count } = await query;
      if (error) {
        const isProd = process.env.NODE_ENV === 'production' || process.env.VERCEL_ENV === 'production';
        return res.status(400).json({ success: false, error: isProd ? 'Database operation failed.' : error.message, code: error.code });
      }
      return res.status(200).json({ success: true, data: data ?? null, count: count ?? null });
    }

    // =========================================================================
    // 9C. AUTHENTICATED SELF-SCOPED STUDENT DB PROXY (/api/student/db)
    // Allows logged-in students to read their own profile/payments/ID cards/results
    // and save/update their own courses (`student_results`) behind locked-down RLS
    // without ever exposing other students' data or `password_hash`.
    // =========================================================================
    if (route === '/api/student/db' && method === 'POST') {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      const body = await parseRequestBody(req);
      const session = extractStudentSession(req, body);
      if (!session || session.type !== 'STUDENT_SESSION' || (!session.sub && !session.regNo)) {
        return res.status(401).json({ success: false, error: 'Unauthorized: Valid student session required.' });
      }
      if (!supabase) {
        return res.status(503).json({ success: false, error: 'Database client unavailable.' });
      }

      const studentId = String(session.sub || '').trim();
      const studentRegNo = String(session.regNo || '').trim().toUpperCase();
      const { table, action = 'select', columns, ops = [], payload, options = {} } = body;

      const STUDENT_ALLOWED = {
        payment_fees: ['select'],
        profiles: ['select', 'update'],
        verified_students: ['select'],
        payments: ['select'],
        departmental_dues: ['select'],
        dues_payments: ['select'],
        id_card_applications: ['select'],
        student_results: ['select'],
        results: ['select']
      };

      if (!table || !Object.prototype.hasOwnProperty.call(STUDENT_ALLOWED, table)) {
        return res.status(403).json({ success: false, error: 'Table access not permitted for student sessions.' });
      }
      if (!STUDENT_ALLOWED[table].includes(action)) {
        return res.status(403).json({ success: false, error: `Action '${action}' not permitted on '${table}' for student sessions.` });
      }

      // SEC-02: Block writing protected identity/privilege/credential/official-publication fields.
      // Students are explicitly permitted to enter and update their own self-service result fields
      // (`grade`, `score`, `test`, `exam`, `gp`, `gpa`, `cgpa`, `remark`, etc.), strictly scoped to their own session.
      const FORBIDDEN_STUDENT_WRITE_FIELDS = new Set([
        'password_hash', 'password_salt', 'salt', 'role', 'is_super_admin',
        'is_active', 'verified', 'is_verified', 'paid', 'amount',
        'is_published', 'is_official', 'published_at'
      ]);
      const FORBIDDEN_PROFILE_STATUS = new Set(['status']);
      const sanitizeStudentPayload = (obj) => {
        if (!obj || typeof obj !== 'object') return false;
        const rows = Array.isArray(obj) ? obj : [obj];
        for (const r of rows) {
          if (!r || typeof r !== 'object') continue;
          for (const k of Object.keys(r)) {
            const lower = k.toLowerCase();
            if (FORBIDDEN_STUDENT_WRITE_FIELDS.has(lower)) return false;
            if (table === 'profiles' && FORBIDDEN_PROFILE_STATUS.has(lower)) return false;
          }
          if (table === 'profiles') {
            if (r.registration_number && normalizeRegKey(r.registration_number) !== normalizeRegKey(studentRegNo)) return false;
            if (r.matric_number && normalizeRegKey(r.matric_number) !== normalizeRegKey(studentRegNo)) return false;
            if (r.id && String(r.id).trim() !== studentId) return false;
          }
          if (table === 'student_results' || table === 'results') {
            if (r.student_id && studentId && String(r.student_id).trim() !== studentId) return false;
            if (r.registration_number && studentRegNo && normalizeRegKey(r.registration_number) !== normalizeRegKey(studentRegNo)) return false;
            if (r.matric_number && studentRegNo && normalizeRegKey(r.matric_number) !== normalizeRegKey(studentRegNo)) return false;
            // Force ownership binding and non-official flag unconditionally on inserts/upserts
            if (action === 'insert' || action === 'upsert') {
              if (studentId) r.student_id = studentId;
              if (studentRegNo) {
                r.registration_number = studentRegNo;
                r.matric_number = studentRegNo;
              }
              r.is_official = false;
              r.is_published = false;
            }
          }
        }
        return true;
      };
      if ((action === 'insert' || action === 'update' || action === 'upsert') && !sanitizeStudentPayload(payload)) {
        return res.status(403).json({ success: false, error: 'Forbidden: Students may only modify allowed fields on their own records.' });
      }

      const safeOptions = options && typeof options === 'object' ? options : undefined;
      let query;
      if (action === 'select') {
        if (!isSafeColumnList(columns)) {
          return res.status(400).json({ success: false, error: 'Explicit safe column list is required.' });
        }
        query = supabase.from(table).select(columns, safeOptions);
      } else if (action === 'insert') {
        query = supabase.from(table).insert(payload, safeOptions);
      } else if (action === 'update') {
        query = supabase.from(table).update(payload, safeOptions);
      } else if (action === 'upsert') {
        query = supabase.from(table).upsert(payload, safeOptions);
      } else if (action === 'delete') {
        query = supabase.from(table).delete(safeOptions);
      }

      // Apply safe chained PostgREST ops
      const SAFE_OPS = new Set(['eq', 'neq', 'gt', 'gte', 'lt', 'lte', 'like', 'ilike', 'in', 'is', 'or', 'order', 'limit', 'range', 'select', 'single', 'maybeSingle']);
      if (Array.isArray(ops)) {
        for (const step of ops) {
          if (!step || !SAFE_OPS.has(step.op)) continue;
          const args = Array.isArray(step.args) ? step.args : [];
          if (step.op === 'select') {
            const cols = args[0];
            if (cols !== undefined && !isSafeColumnList(cols)) {
              return res.status(400).json({ success: false, error: 'Wildcard *, embedding, and password_hash are forbidden in select().' });
            }
            query = query.select(...args);
          } else if (step.op === 'limit') {
            query = query.limit(Math.min(Math.max(Number(args[0]) || 100, 1), 300));
          } else if (step.op === 'range') {
            const from = Math.max(Number(args[0]) || 0, 0);
            const to = Math.min(Math.max(Number(args[1]) || from + 99, from), from + 299);
            query = query.range(from, to);
          } else if (step.op === 'or') {
            const expr = String(args[0] || '');
            if (/password_hash|password_salt|is_super_admin/i.test(expr)) {
              return res.status(400).json({ success: false, error: 'Protected fields are forbidden in or() filters.' });
            }
            query = query.or(...args);
          } else {
            query = query[step.op](...args);
          }
        }
      }

      // Enforce mandatory server-side row ownership filter so a student can NEVER read/write another student's data
      if (table === 'profiles' && studentId) {
        query = query.eq('id', studentId);
      } else if (table === 'verified_students' && studentRegNo) {
        query = query.ilike('registration_number', studentRegNo);
      } else if (
        (table === 'payments' || table === 'departmental_dues' || table === 'dues_payments' || table === 'id_card_applications' || table === 'student_results' || table === 'results') &&
        action !== 'insert' &&
        action !== 'upsert'
      ) {
        const ownershipClauses = [];
        if (studentId) ownershipClauses.push(`student_id.eq.${studentId}`);
        if (studentRegNo) ownershipClauses.push(`registration_number.ilike.${studentRegNo}`);
        if (ownershipClauses.length > 0) {
          query = query.or(ownershipClauses.join(','));
        }
        // SEC-02: Students may never modify or delete official/published academic result rows
        if (
          (table === 'student_results' || table === 'results') &&
          (action === 'update' || action === 'delete')
        ) {
          query = query.eq('is_official', false).eq('is_published', false);
        }
      }

      const { data, error, count } = await query;
      if (error) {
        const isProd = process.env.NODE_ENV === 'production' || process.env.VERCEL_ENV === 'production';
        return res.status(400).json({ success: false, error: isProd ? 'Database operation failed.' : error.message, code: error.code });
      }
      return res.status(200).json({ success: true, data: data ?? null, count: count ?? null });
    }

    // =========================================================================
    // 9D. DEDICATED STUDENT RESULTS API (/api/student/results, /save)
    // Official grades live in `student_results` (Admin write-only).
    // Student self-entered grades live in `student_self_results`.
    // Official grades ALWAYS override self-entered grades per course/session/sem.
    // =========================================================================
    if (
      (route === '/api/student/results' && (method === 'GET' || method === 'DELETE')) ||
      (route === '/api/student/results/save' && method === 'POST')
    ) {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      const body = method === 'GET' ? {} : await parseRequestBody(req);
      const session = extractStudentSession(req, body);
      if (!session || session.type !== 'STUDENT_SESSION' || (!session.sub && !session.regNo)) {
        return res.status(401).json({ success: false, error: 'Unauthorized: Valid student session required.' });
      }
      if (!supabase) {
        return res.status(503).json({ success: false, error: 'Database client unavailable.' });
      }

      const studentId = String(session.sub || '').trim();
      const studentRegNo = String(session.regNo || '').trim().toUpperCase();
      const studentName = String(session.name || session.fullName || 'Student').trim();

      const normalizeSem = (val) => {
        const s = String(val || 'First Semester').trim().toLowerCase();
        return s.includes('second') || s.includes('2nd') || s.includes('rain')
          ? 'Second Semester'
          : 'First Semester';
      };
      const normalizeLvlNum = (val) => {
        const n = parseInt(String(val || '100').replace(/\D/g, ''), 10);
        return [100, 200, 300, 400, 500].includes(n) ? n : 100;
      };
      const makeResultKey = (courseCode, academicSession, semester) =>
        `${String(courseCode || '').trim().toUpperCase()}__${String(academicSession || '').trim()}__${normalizeSem(semester)}`;

      const isMissingTableError = (err) => {
        if (!err) return false;
        const msg = String(err.message || '');
        return err.code === '42P01' || err.code === 'PGRST205' || msg.includes('does not exist') || msg.includes('Could not find the table');
      };

      const isUuid = (val) =>
        typeof val === 'string' &&
        /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/.test(val);

      const GRADE_POINTS = { A: 5.0, B: 4.0, C: 3.0, D: 2.0, E: 1.0, F: 0.0 };
      const computeServerGrade = (entryMode, rawScore, rawGrade) => {
        if (entryMode === 'grade') {
          const g = String(rawGrade || '').trim().toUpperCase();
          if (!Object.prototype.hasOwnProperty.call(GRADE_POINTS, g)) {
            return { error: 'Please select a valid letter grade (A, B, C, D, E, or F).' };
          }
          return { entry_mode: 'grade', score: null, grade: g, grade_point: GRADE_POINTS[g] };
        }
        const num = Number(rawScore);
        if (rawScore === '' || rawScore === null || rawScore === undefined || !Number.isFinite(num) || num < 0 || num > 100) {
          return { error: 'Please enter a valid score between 0 and 100.' };
        }
        const cleanScore = Number(num.toFixed(2));
        let g = 'F';
        if (cleanScore >= 70) g = 'A';
        else if (cleanScore >= 60) g = 'B';
        else if (cleanScore >= 50) g = 'C';
        else if (cleanScore >= 45) g = 'D';
        else if (cleanScore >= 40) g = 'E';
        return { entry_mode: 'score', score: cleanScore, grade: g, grade_point: GRADE_POINTS[g] };
      };

      const OFFICIAL_FULL_COLS = 'id, student_id, user_id, registration_number, matric_number, student_name, course_id, course_code, course_title, credit_units, units, level, semester, academic_session, session, entry_mode, test, exam, score, grade, grade_point, quality_points, gp, status, grading_scale_version, created_at, updated_at';
      const OFFICIAL_BASE_COLS = 'id, matric_number, student_name, course_code, course_title, units, level, semester, session, test, exam, score, grade, gp, status, created_at, updated_at';
      const SELF_COLS = 'id, student_id, user_id, registration_number, matric_number, student_name, course_id, course_code, course_title, credit_units, level, semester, academic_session, entry_mode, score, grade, grade_point, quality_points, status, grading_scale_version, created_at, updated_at';

      const fetchOfficialRows = async () => {
        const clauses = [];
        if (studentId) clauses.push(`student_id.eq.${studentId}`);
        if (studentRegNo) {
          clauses.push(`registration_number.ilike.${studentRegNo}`);
          clauses.push(`matric_number.ilike.${studentRegNo}`);
        }
        let res = await supabase
          .from('student_results')
          .select(OFFICIAL_FULL_COLS)
          .or(clauses.join(','))
          .order('created_at', { ascending: true });

        if (res.error && (res.error.code === '42703' || res.error.code === 'PGRST204' || String(res.error.message || '').includes('does not exist'))) {
          res = await supabase
            .from('student_results')
            .select(OFFICIAL_BASE_COLS)
            .ilike('matric_number', studentRegNo)
            .order('created_at', { ascending: true });
        }
        return Array.isArray(res.data) ? res.data : [];
      };

      const fetchSelfRows = async () => {
        const clauses = [];
        if (studentId) clauses.push(`student_id.eq.${studentId}`);
        if (studentRegNo) clauses.push(`registration_number.ilike.${studentRegNo}`);
        const res = await supabase
          .from('student_self_results')
          .select(SELF_COLS)
          .or(clauses.join(','))
          .order('created_at', { ascending: true });

        if (res.error) {
          if (isMissingTableError(res.error)) return { rows: [], tableMissing: true };
          return { rows: [], error: res.error };
        }
        return { rows: Array.isArray(res.data) ? res.data : [], tableMissing: false };
      };

      // ─── GET /api/student/results: Merged Official (priority) + Self-Entered ───
      if (route === '/api/student/results' && method === 'GET') {
        const [officialRows, selfResult] = await Promise.all([
          fetchOfficialRows(),
          fetchSelfRows()
        ]);

        const mergedByKey = new Map();

        // 1. Insert self-entered rows first
        for (const r of selfResult.rows) {
          const key = makeResultKey(r.course_code, r.academic_session, r.semester);
          mergedByKey.set(key, {
            ...r,
            is_official: false,
            source: 'student'
          });
        }

        // 2. Official rows ALWAYS override any student self-entered row for the same course/session/semester
        for (const r of officialRows) {
          const sess = r.academic_session || r.session || '2026/2027';
          const key = makeResultKey(r.course_code, sess, r.semester);
          mergedByKey.set(key, {
            ...r,
            academic_session: sess,
            is_official: true,
            source: 'official'
          });
        }

        return res.status(200).json({
          success: true,
          data: Array.from(mergedByKey.values()),
          officialCount: officialRows.length,
          selfCount: selfResult.rows.length
        });
      }

      // ─── POST /api/student/results/save: Server-validated save to student_self_results ───
      if (route === '/api/student/results/save' && method === 'POST') {
        const rawEntries = Array.isArray(body.entries) ? body.entries : (body.courseCode || body.course_code || body.courseId || body.course_id ? [body] : []);
        if (rawEntries.length === 0) {
          return res.status(400).json({ success: false, error: 'No result entries provided.' });
        }
        if (rawEntries.length > 40) {
          return res.status(400).json({ success: false, error: 'Maximum of 40 course entries per save request.' });
        }

        // Load official rows for this student so we strictly reject/skip overwriting any official grade
        const officialRows = await fetchOfficialRows();
        const officialKeySet = new Set(
          officialRows.map((r) => makeResultKey(r.course_code, r.academic_session || r.session, r.semester))
        );

        // Fetch referenced courses from authoritative catalog to verify credit units & metadata
        const courseIds = rawEntries.map((e) => e.courseId || e.course_id).filter(isUuid);
        const courseCodes = Array.from(new Set(rawEntries.map((e) => String(e.courseCode || e.course_code || '').trim().toUpperCase()).filter(Boolean)));
        let catalogById = new Map();
        let catalogByCode = new Map();
        if (courseIds.length > 0 || courseCodes.length > 0) {
          const catalogQuery = courseIds.length > 0
            ? supabase.from('courses').select('id, code, title, credit_units, level, semester, academic_session').in('id', courseIds)
            : supabase.from('courses').select('id, code, title, credit_units, level, semester, academic_session').in('code', courseCodes);
          const { data: catRows } = await catalogQuery;
          if (Array.isArray(catRows)) {
            for (const c of catRows) {
              if (c.id) catalogById.set(c.id, c);
              if (c.code) catalogByCode.set(String(c.code).trim().toUpperCase(), c);
            }
          }
        }

        const now = new Date().toISOString();
        const savedRows = [];
        let skippedOfficial = 0;

        for (const item of rawEntries) {
          const rawCode = String(item.courseCode || item.course_code || '').trim().toUpperCase();
          const rawCourseId = item.courseId || item.course_id;
          const catCourse = (isUuid(rawCourseId) ? catalogById.get(rawCourseId) : null) || catalogByCode.get(rawCode) || null;

          const courseCode = String(catCourse?.code || rawCode).trim().toUpperCase();
          if (!courseCode) {
            return res.status(400).json({ success: false, error: 'Each entry must include a valid course code.' });
          }

          const academicSession = String(item.academicSession || item.academic_session || item.session || catCourse?.academic_session || '2026/2027').trim();
          const semester = normalizeSem(item.semester || catCourse?.semester || 'First Semester');
          const level = normalizeLvlNum(item.level || catCourse?.level || 100);

          // Never allow student write if an official grade already exists for this course/session/semester
          if (officialKeySet.has(makeResultKey(courseCode, academicSession, semester))) {
            skippedOfficial += 1;
            continue;
          }

          const mode = (item.entryMode === 'grade' || item.entry_mode === 'grade') ? 'grade' : 'score';
          const computed = computeServerGrade(mode, item.score, item.grade);
          if (computed.error) {
            return res.status(400).json({ success: false, error: `${courseCode}: ${computed.error}` });
          }

          const units = Math.min(12, Math.max(1, parseInt(catCourse?.credit_units ?? item.creditUnits ?? item.credit_units ?? item.units, 10) || 3));
          const qualityPoints = Number((units * computed.grade_point).toFixed(2));

          const rowPayload = {
            student_id: studentId || studentRegNo,
            user_id: isUuid(studentId) ? studentId : null,
            registration_number: studentRegNo,
            matric_number: studentRegNo,
            student_name: String(item.studentName || item.student_name || studentName).trim(),
            course_id: isUuid(catCourse?.id || rawCourseId) ? (catCourse?.id || rawCourseId) : null,
            course_code: courseCode,
            course_title: String(catCourse?.title || item.courseTitle || item.course_title || courseCode).trim(),
            credit_units: units,
            level,
            semester,
            academic_session: academicSession,
            entry_mode: computed.entry_mode,
            score: computed.score,
            grade: computed.grade,
            grade_point: computed.grade_point,
            quality_points: qualityPoints,
            status: computed.grade === 'F' ? 'Carry Over' : 'Passed',
            grading_scale_version: '5.0',
            updated_at: now
          };

          // Find existing self-entered row for this student/course/session/semester
          const { data: existingRows, error: findErr } = await supabase
            .from('student_self_results')
            .select('id')
            .ilike('registration_number', studentRegNo)
            .ilike('course_code', courseCode)
            .eq('academic_session', academicSession)
            .eq('semester', semester)
            .limit(1);

          if (findErr) {
            if (isMissingTableError(findErr)) {
              return res.status(503).json({
                success: false,
                error: 'Student self-results table is not yet initialized. Please run the latest database migration.'
              });
            }
            return res.status(400).json({ success: false, error: findErr.message || 'Failed to look up existing result.' });
          }

          let saveRes;
          if (Array.isArray(existingRows) && existingRows.length > 0 && existingRows[0]?.id) {
            saveRes = await supabase
              .from('student_self_results')
              .update(rowPayload)
              .eq('id', existingRows[0].id)
              .select(SELF_COLS)
              .single();
          } else {
            saveRes = await supabase
              .from('student_self_results')
              .insert([rowPayload])
              .select(SELF_COLS)
              .single();
          }

          if (saveRes.error) {
            return res.status(400).json({ success: false, error: saveRes.error.message || `Failed to save ${courseCode}.` });
          }
          if (saveRes.data) {
            savedRows.push({ ...saveRes.data, is_official: false, source: 'student' });
          }
        }

        return res.status(200).json({
          success: true,
          count: savedRows.length,
          data: savedRows,
          skippedOfficial
        });
      }

      // ─── DELETE /api/student/results: Delete ONLY from student_self_results ───
      if (route === '/api/student/results' && method === 'DELETE') {
        const resultId = body.resultId || body.id || fullUrl.searchParams.get('resultId');
        const courseCode = String(body.courseCode || body.course_code || fullUrl.searchParams.get('courseCode') || '').trim().toUpperCase();
        const academicSession = String(body.academicSession || body.academic_session || fullUrl.searchParams.get('academicSession') || '').trim();
        const semester = body.semester || fullUrl.searchParams.get('semester') ? normalizeSem(body.semester || fullUrl.searchParams.get('semester')) : '';

        if (!resultId && !courseCode) {
          return res.status(400).json({ success: false, error: 'resultId or courseCode is required.' });
        }

        let delQuery = supabase
          .from('student_self_results')
          .delete()
          .ilike('registration_number', studentRegNo);

        if (isUuid(resultId)) {
          delQuery = delQuery.eq('id', resultId);
        } else {
          delQuery = delQuery.ilike('course_code', courseCode);
          if (academicSession) delQuery = delQuery.eq('academic_session', academicSession);
          if (semester) delQuery = delQuery.eq('semester', semester);
        }

        const { error: delErr } = await delQuery;
        if (delErr && !isMissingTableError(delErr)) {
          return res.status(400).json({ success: false, error: delErr.message || 'Failed to delete result.' });
        }
        return res.status(200).json({ success: true });
      }
    }

    // =========================================================================
    // 10. ADMIN PAYMENT EMAIL NOTIFICATIONS MONITORING & RETRY (/api/admin/payment-notifications/*)
    // =========================================================================
    if (route.startsWith('/api/admin/payment-notifications')) {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');

      const session = requireAdminSession(req, fullUrl);

      if (!session) {
        return res.status(401).json({ error: 'Unauthorized: Admin authentication token required' });
      }
      if (!hasAdminScope(session, ['student_portal', 'portal', 'portal_admin'])) {
        return res.status(403).json({ error: 'Forbidden: Portal Admin or Super Admin privileges required to access payment notifications.' });
      }

      if (route === '/api/admin/payment-notifications' && method === 'GET') {
        const status = fullUrl.searchParams.get('status') || 'ALL';
        const paymentType = fullUrl.searchParams.get('paymentType') || 'ALL';
        const search = fullUrl.searchParams.get('search') || '';
        const limit = parseInt(fullUrl.searchParams.get('limit') || '50', 10);
        const offset = parseInt(fullUrl.searchParams.get('offset') || '0', 10);

        const logs = await getPaymentNotificationLogs({ status, paymentType, search, limit, offset });
        return res.status(200).json(logs);
      }

      if ((route === '/api/admin/payment-notifications/retry' || route === '/api/admin/payment-notifications') && method === 'POST') {
        const body = await parseRequestBody(req);
        const notificationId = body.notificationId || body.id;
        if (!notificationId) {
          return res.status(400).json({ error: 'Missing notificationId parameter for retry.' });
        }

        const retryResult = await retryPaymentNotification({ notificationId });
        return res.status(retryResult.success ? 200 : 400).json(retryResult);
      }
    }

    // Default 404 for unmapped API routes
    return res.status(404).json({ error: `Endpoint not found: ${method} ${route}` });
  } catch (err) {
    if (err?.statusCode === 413) {
      return res.status(413).json({ error: 'Request payload exceeds maximum allowed size.' });
    }
    await reportServerError({ error: err, route, method, statusCode: 500 });
    const isProd = process.env.NODE_ENV === 'production' || process.env.VERCEL_ENV === 'production';
    return res.status(500).json({ error: isProd ? 'Internal server error' : (err.message || 'Internal server error') });
  }
}
