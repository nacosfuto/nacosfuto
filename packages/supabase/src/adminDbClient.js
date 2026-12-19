/**
 * @file packages/supabase/src/adminDbClient.js
 * Minimal-egress authenticated client helper for Admin Dashboards to call
 * POST /api/admin/db after Supabase RLS is locked down.
 *
 * Ensures admins keep using their existing dashboard UI without ever needing
 * direct Supabase access, while strictly requiring explicit columns (no '*').
 */

export async function adminDbRequest({
  token,
  table,
  action = 'select',
  columns,
  filters = [],
  payload,
  orderBy,
  limit = 50,
  offset = 0
}) {
  if (action === 'select' && (!columns || typeof columns !== 'string' || columns.includes('*'))) {
    throw new Error('Explicit column list is required for adminDbRequest (wildcard * forbidden).');
  }

  const headers = { 'Content-Type': 'application/json' };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch('/api/admin/db', {
    method: 'POST',
    credentials: 'include',
    headers,
    body: JSON.stringify({ table, action, columns, filters, payload, orderBy, limit, offset })
  });

  const json = await res.json().catch(() => ({}));
  if (!res.ok || json.success === false) {
    throw new Error(json.error || `Admin DB request failed (${res.status})`);
  }
  return json.data || [];
}
