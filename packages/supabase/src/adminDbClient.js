/**
 * @file packages/supabase/src/adminDbClient.js
 * Minimal-egress authenticated client helper and transparent browser write proxy
 * for Admin Dashboards to execute mutations via POST /api/admin/db after
 * Supabase RLS is locked down.
 *
 * Ensures:
 * - All 26 shared service files keep working from the admin UI without brittle rewrites.
 * - Reads remain fast & cached via @nacos/state + explicit column selection.
 * - Server strictly enforces admin auth, table-level RBAC scopes, and zero wildcard `*`.
 */

const ADMIN_SESSION_KEYS = [
  'nacos_website_admin_session',
  'nacos_portal_admin_session',
  'nacos_electra_admin_session',
  'nacos_upskill_admin_session'
];

function getActiveAdminTokenFromBrowser() {
  if (typeof window === 'undefined' || !window.localStorage) return '';
  for (const key of ADMIN_SESSION_KEYS) {
    try {
      const raw = window.localStorage.getItem(key);
      if (!raw) continue;
      const parsed = JSON.parse(raw);
      if (parsed?.token && (!parsed.expires_at || Date.now() < parsed.expires_at)) {
        return parsed.token;
      }
    } catch { /* ignore invalid session JSON */ }
  }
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
  limit = 50,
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
 * Builds a thenable PostgREST-compatible query builder that executes via POST /api/admin/db
 * when awaited (for insert/update/upsert/delete chains inside browser admin sessions).
 */
function createProxiedWriteBuilder(table, action, payload, options) {
  const ops = [];
  const execute = async () => {
    const token = getActiveAdminTokenFromBrowser();
    const headers = { 'Content-Type': 'application/json' };
    if (token) headers.Authorization = `Bearer ${token}`;

    try {
      const res = await fetch('/api/admin/db', {
        method: 'POST',
        credentials: 'include',
        headers,
        body: JSON.stringify({ table, action, payload, options, ops })
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || json.success === false) {
        return {
          data: null,
          error: { message: json.error || `Admin DB request failed (${res.status})`, code: json.code || String(res.status) },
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
 * Wraps a Supabase browser client so that when an authenticated admin session exists
 * in the browser, all write operations (.insert/.update/.upsert/.delete) automatically
 * route through the authenticated, scope-checked POST /api/admin/db endpoint.
 */
export function createSupabaseAdminWriteProxy(rawClient) {
  if (typeof window === 'undefined' || !rawClient) return rawClient;

  return new Proxy(rawClient, {
    get(target, prop) {
      if (prop === 'from') {
        return (table) => {
          const baseQuery = target.from(table);
          if (!getActiveAdminTokenFromBrowser()) {
            return baseQuery;
          }
          return new Proxy(baseQuery, {
            get(qTarget, qProp) {
              if (qProp === 'insert' || qProp === 'update' || qProp === 'upsert' || qProp === 'delete') {
                return (payloadOrOptions, maybeOptions) => {
                  if (qProp === 'delete') {
                    return createProxiedWriteBuilder(table, 'delete', undefined, payloadOrOptions);
                  }
                  return createProxiedWriteBuilder(table, qProp, payloadOrOptions, maybeOptions);
                };
              }
              const val = qTarget[qProp];
              return typeof val === 'function' ? val.bind(qTarget) : val;
            }
          });
        };
      }
      const value = target[prop];
      return typeof value === 'function' ? value.bind(target) : value;
    }
  });
}
