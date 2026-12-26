/**
 * @file packages/supabase/src/server/apiSecurityHelpers.js
 * Shared server-side security and validation helpers extracted from api/index.js.
 */

import { extractRootDomain } from '../../../config/urls.js';

export function isAllowedOrigin(origin) {
  if (!origin) return false;
  try {
    const { hostname, protocol } = new URL(origin);
    if (protocol !== 'https:' && protocol !== 'http:') return false;
    const isProdEnv = process.env.NODE_ENV === 'production' || process.env.VERCEL_ENV === 'production';
    if (!isProdEnv && (hostname === 'localhost' || hostname === '127.0.0.1')) return true;
    if (hostname === 'nacosfuto.com.ng' || hostname.endsWith('.nacosfuto.com.ng')) return true;
    if (hostname === 'nacosfuto.org.ng' || hostname.endsWith('.nacosfuto.org.ng')) return true;
    const configuredSite = process.env.PUBLIC_SITE_URL || process.env.SITE_URL || '';
    if (configuredSite) {
      try {
        const siteHost = new URL(/^https?:\/\//i.test(configuredSite) ? configuredSite : `https://${configuredSite}`).hostname;
        const siteRoot = extractRootDomain(siteHost);
        if (siteRoot && (hostname === siteRoot || hostname.endsWith(`.${siteRoot}`))) return true;
      } catch (_) {}
    }
    const vercelHost = (process.env.VERCEL_URL || '').replace(/^https?:\/\//, '').split('/')[0];
    if (vercelHost && hostname === vercelHost) return true;
    const extraOrigins = (process.env.ALLOWED_ORIGINS || '').split(',').map(s => s.trim()).filter(Boolean);
    if (extraOrigins.includes(origin) || extraOrigins.includes(hostname)) return true;
    return false;
  } catch (_) {
    return false;
  }
}

export function sanitizeStorageKey(rawKey) {
  const clean = String(rawKey || '').replace(/^\/+/, '').trim();
  if (!clean || clean.includes('..') || clean.includes('\\') || clean.includes('\0')) {
    return null;
  }
  return clean;
}

export function isSafeInlineMimeType(contentType) {
  const lower = String(contentType || '').toLowerCase().split(';')[0].trim();
  return (
    lower === 'application/pdf' ||
    lower === 'image/png' ||
    lower === 'image/jpeg' ||
    lower === 'image/webp' ||
    lower === 'image/gif' ||
    lower === 'text/plain'
  );
}

/**
 * SEC-03: Strict explicit column list guard shared across select, insert, upsert,
 * and chained select() ops on both /api/admin/db and /api/student/db.
 * Blocks wildcards (*), PostgREST embedding parentheses, and credential fields.
 */
export function isSafeColumnList(columns) {
  if (!columns || typeof columns !== 'string') return false;
  const trimmed = columns.trim();
  if (!trimmed) return false;
  if (trimmed.includes('*') || trimmed.includes('(') || trimmed.includes(')')) return false;
  if (/password_hash|password_salt/i.test(trimmed)) return false;
  return true;
}
