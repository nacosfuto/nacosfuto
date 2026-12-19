/**
 * @file packages/supabase/src/server/errorReporter.js
 * Lightweight, zero-dependency, PII-scrubbing structured error reporter for
 * the NACOS FUTO serverless API.
 *
 * - Always emits structured JSON logs for Vercel Log Drains / observability.
 * - Optionally forwards scrubbed error alerts to `ALERT_WEBHOOK_URL` if set.
 * - Automatically strips emails, Authorization/Bearer tokens, OTPs, passwords,
 *   and matric/registration numbers from messages and context payloads.
 */

const SENSITIVE_KEY_PATTERN = /(password|passwd|pwd|otp|code|token|secret|authorization|cookie|api[_-]?key|signature|email|phone|matric|reg[_-]?no|registration)/i;
const EMAIL_PATTERN = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;
const BEARER_PATTERN = /Bearer\s+[A-Za-z0-9._\-~+/]+=*/gi;
const MATRIC_PATTERN = /\b20\d{2}\d{6,8}\b/g;

export function scrubPiiString(input) {
  if (typeof input !== 'string') return input;
  return input
    .replace(BEARER_PATTERN, 'Bearer [REDACTED]')
    .replace(EMAIL_PATTERN, '[EMAIL_REDACTED]')
    .replace(MATRIC_PATTERN, '[ID_REDACTED]');
}

export function scrubPiiObject(value, depth = 0) {
  if (depth > 4 || value == null) return value;
  if (typeof value === 'string') return scrubPiiString(value);
  if (Array.isArray(value)) return value.slice(0, 20).map(item => scrubPiiObject(item, depth + 1));
  if (typeof value !== 'object') return value;

  const out = {};
  for (const [k, v] of Object.entries(value)) {
    if (SENSITIVE_KEY_PATTERN.test(k)) {
      out[k] = '[REDACTED]';
    } else {
      out[k] = scrubPiiObject(v, depth + 1);
    }
  }
  return out;
}

export function buildErrorEvent({ error, route = 'unknown', method = 'UNKNOWN', statusCode = 500, context = {} }) {
  const rawMessage = error instanceof Error ? error.message : String(error || 'Unknown error');
  const rawStack = error instanceof Error ? String(error.stack || '').split('\n').slice(0, 6).join('\n') : undefined;
  return {
    level: statusCode >= 500 ? 'error' : 'warning',
    service: 'nacosfuto-api',
    timestamp: new Date().toISOString(),
    route: scrubPiiString(route),
    method,
    statusCode,
    message: scrubPiiString(rawMessage),
    stack: rawStack ? scrubPiiString(rawStack) : undefined,
    context: scrubPiiObject(context)
  };
}

export async function reportServerError(params) {
  const event = buildErrorEvent(params);
  console.error(JSON.stringify(event));

  const webhookUrl = process.env.ALERT_WEBHOOK_URL;
  if (webhookUrl && /^https:\/\//i.test(webhookUrl)) {
    try {
      await fetch(webhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: `[NACOS FUTO API ${event.statusCode}] ${event.method} ${event.route}: ${event.message}`,
          event
        })
      });
    } catch {
      // Alert delivery must never crash the primary error handler
    }
  }

  return event;
}
