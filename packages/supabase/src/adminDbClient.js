/**
 * @file packages/supabase/src/adminDbClient.js
 * Minimal-egress authenticated client helper and transparent browser proxy
 * for Admin Dashboards (via POST /api/admin/db) and logged-in Students
 * (via POST /api/student/db) so all shared services work seamlessly behind
 * locked-down Supabase RLS.
 *
 * Ensures:
 * - Zero weakening of RLS: sensitive PII/auth/payment/voting tables stay service_role only.
 * - Admin dashboards can READ counts/lists AND execute writes on private tables.
 * - Logged-in students can READ their own profile/payments/ID cards/results AND save courses.
 * - Public CMS reads continue directly to Supabase CDN with minimal egress.
 */

// Tables locked to service_role only by 20261219_lockdown_rls_policies.sql
const PRIVATE_TABLES = new Set([
  'profiles',
  'verified_students',
  'id_card_applications',
  'student_results',
  'results',
  'payments',
  'payment_fees',
  'departmental_dues',
  'dues_payments',
  'payment_notifications',
  'account_recovery_requests',
  'admin_audit_logs',
  'audit_logs',
  'resource_downloads',
  'resource_views',
  'electra_accreditations',
  'electra_votes',
  'webhook_events',
  'privacy_data_requests',
  'admin_notifications',
  'upskill_enrollments',
  'upskill_creator_applications'
]);

const STUDENT_PROXIED_TABLES = new Set([
  'profiles',
  'verified_students',
  'id_card_applications',
  'student_results',
  'results',
  'payments',
  'payment_fees',
  'departmental_dues',
  'dues_payments'
]);

const ADMIN_SESSION_KEYS = [
  'nacos_website_admin_session',
  'nacos_portal_admin_session',
  'nacos_electra_admin_session',
  'nacos_upskill_admin_session'
];

const STUDENT_SESSION_KEYS = [
  'nacos_user',
  'nacos_student_session_token'
];

function hasActiveAdminSessionInBrowser() {
  // Sessions authenticate via HttpOnly; SameSite=Strict cookie sent with credentials: 'include'.
  // Presence of a non-expired metadata entry in localStorage signals that queries should route via /api/admin/db.
  if (typeof window === 'undefined' || !window.localStorage) return false;
  for (const key of ADMIN_SESSION_KEYS) {
    try {
      const raw = window.localStorage.getItem(key);
      if (!raw) continue;
      const parsed = JSON.parse(raw);
      if (parsed && (!parsed.expires_at || Date.now() < parsed.expires_at)) {
        return true;
      }
    } catch { /* ignore invalid session JSON */ }
  }
  return false;
}

function hasActiveStudentSessionInBrowser() {
  // Sessions authenticate via HttpOnly; SameSite=Strict cookie sent with credentials: 'include'.
  if (typeof window === 'undefined' || !window.localStorage) return false;
  for (const key of STUDENT_SESSION_KEYS) {
    try {
      const raw = window.localStorage.getItem(key);
      if (raw && raw !== 'null' && raw !== '{}') {
        return true;
      }
    } catch { /* ignore storage errors */ }
  }
  return false;
}

function getActiveAdminTokenFromBrowser() {
  return '';
}

export async function adminDbRequest({
  token,
  table,
  action = 'select',
  columns,
  filters = [],
  ops = [],
  payload,
  options,
  orderBy,
  limit = 500,
  offset = 0
}) {
  if (action === 'select' && (!columns || typeof columns !== 'string' || columns.includes('*'))) {
    throw new Error('Explicit column list is required for adminDbRequest (wildcard * forbidden).');
  }

  const effectiveToken = token || getActiveAdminTokenFromBrowser();
  const headers = { 'Content-Type': 'application/json' };
  if (effectiveToken) {
    headers.Authorization = `Bearer ${effectiveToken}`;
  }

  const res = await fetch('/api/admin/db', {
    method: 'POST',
    credentials: 'include',
    headers,
    body: JSON.stringify({ table, action, columns, filters, ops, payload, options, orderBy, limit, offset })
  });

  const json = await res.json().catch(() => ({}));
  if (!res.ok || json.success === false) {
    throw new Error(json.error || `Admin DB request failed (${res.status})`);
  }
  return json.data || [];
}

/**
 * Builds a thenable PostgREST-compatible query builder that executes via
 * POST /api/admin/db or POST /api/student/db when awaited.
 */
function createProxiedQueryBuilder({ endpoint, token, table, action, columns, payload, options }) {
  const ops = [];
  const execute = async () => {
    const headers = { 'Content-Type': 'application/json' };
    if (token) headers.Authorization = `Bearer ${token}`;

    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        credentials: 'include',
        headers,
        body: JSON.stringify({
          table,
          action,
          columns,
          payload,
          options,
          ops
        })
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || json.success === false) {
        return {
          data: null,
          error: { message: json.error || `DB proxy request failed (${res.status})`, code: json.code || String(res.status) },
          count: null
        };
      }
      return { data: json.data ?? null, error: null, count: json.count ?? null };
    } catch (err) {
      return { data: null, error: { message: err.message || 'Network error' }, count: null };
    }
  };

  const chainableMethods = new Set([
    'eq', 'neq', 'gt', 'gte', 'lt', 'lte', 'like', 'ilike', 'in', 'is', 'or',
    'order', 'limit', 'range', 'select', 'single', 'maybeSingle'
  ]);

  const builder = new Proxy({}, {
    get(_target, prop) {
      if (prop === 'then') {
        return (onFulfilled, onRejected) => execute().then(onFulfilled, onRejected);
      }
      if (prop === 'catch') {
        return (onRejected) => execute().catch(onRejected);
      }
      if (prop === 'finally') {
        return (onFinally) => execute().finally(onFinally);
      }
      if (chainableMethods.has(prop)) {
        return (...args) => {
          ops.push({ op: prop, args });
          return builder;
        };
      }
      return undefined;
    }
  });

  return builder;
}

/**
 * Wraps a Supabase browser client so that:
 * - Authenticated ADMIN sessions route ALL writes + private-table reads (and id_card_settings)
 *   through POST /api/admin/db (enforces scopes, explicit columns, and zero wildcard `*`).
 * - Authenticated STUDENT sessions route self-scoped reads & allowed writes on private tables
 *   through POST /api/student/db.
 */
export function createSupabaseAdminWriteProxy(rawClient) {
  if (typeof window === 'undefined' || !rawClient) return rawClient;

  return new Proxy(rawClient, {
    get(target, prop) {
      if (prop === 'from') {
        return (table) => {
          const baseQuery = target.from(table);
          const hasAdminSession = hasActiveAdminSessionInBrowser();

          if (hasAdminSession) {
            return new Proxy(baseQuery, {
              get(qTarget, qProp) {
                if (qProp === 'insert' || qProp === 'update' || qProp === 'upsert' || qProp === 'delete') {
                  return (payloadOrOptions, maybeOptions) => {
                    if (qProp === 'delete') {
                      return createProxiedQueryBuilder({
                        endpoint: '/api/admin/db',
                        token: '',
                        table,
                        action: 'delete',
                        options: payloadOrOptions
                      });
                    }
                    return createProxiedQueryBuilder({
                      endpoint: '/api/admin/db',
                      token: '',
                      table,
                      action: qProp,
                      payload: payloadOrOptions,
                      options: maybeOptions
                    });
                  };
                }
                if (qProp === 'select' && (PRIVATE_TABLES.has(table) || table === 'id_card_settings')) {
                  return (columns, options) => {
                    if (typeof columns === 'string' && !columns.includes('*') && !columns.includes('(') && !/password_hash/i.test(columns)) {
                      return createProxiedQueryBuilder({
                        endpoint: '/api/admin/db',
                        token: '',
                        table,
                        action: 'select',
                        columns,
                        options
                      });
                    }
                    return qTarget.select(columns, options);
                  };
                }
                const val = qTarget[qProp];
                return typeof val === 'function' ? val.bind(qTarget) : val;
              }
            });
          }

          const hasStudentSession = hasActiveStudentSessionInBrowser();
          if (hasStudentSession && STUDENT_PROXIED_TABLES.has(table)) {
            return new Proxy(baseQuery, {
              get(qTarget, qProp) {
                if (qProp === 'select') {
                  return (columns, options) => {
                    if (typeof columns === 'string' && !columns.includes('*') && !columns.includes('(') && !/password_hash/i.test(columns)) {
                      return createProxiedQueryBuilder({
                        endpoint: '/api/student/db',
                        token: '',
                        table,
                        action: 'select',
                        columns,
                        options
                      });
                    }
                    return qTarget.select(columns, options);
                  };
                }
                if (
                  (qProp === 'insert' || qProp === 'update' || qProp === 'upsert' || qProp === 'delete') &&
                  (table === 'student_results' || table === 'results' || (table === 'profiles' && qProp === 'update'))
                ) {
                  return (payloadOrOptions, maybeOptions) => {
                    if (qProp === 'delete') {
                      return createProxiedQueryBuilder({
                        endpoint: '/api/student/db',
                        token: '',
                        table,
                        action: 'delete',
                        options: payloadOrOptions
                      });
                    }
                    return createProxiedQueryBuilder({
                      endpoint: '/api/student/db',
                      token: '',
                      table,
                      action: qProp,
                      payload: payloadOrOptions,
                      options: maybeOptions
                    });
                  };
                }
                const val = qTarget[qProp];
                return typeof val === 'function' ? val.bind(qTarget) : val;
              }
            });
          }

          return baseQuery;
        };
      }
      const value = target[prop];
      return typeof value === 'function' ? value.bind(target) : value;
    }
  });
}
