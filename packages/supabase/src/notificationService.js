import { supabase } from './client.js';

const NOTIFICATIONS_STORAGE_KEY = 'nacos_admin_notifications_db';

// Zero hardcoded mock notifications — all notifications load live from Supabase
const INITIAL_NOTIFICATIONS = [];

export async function fetchAdminNotificationsFromSupabase() {
  try {
    if (supabase) {
      // 1. Prefer normalized ADR-002 Wave 2 table (bounded to latest 50 rows)
      const { data: normRows, error: normErr } = await supabase
        .from('admin_notifications')
        .select('id, scope, title, message, severity, is_read, metadata, created_at')
        .order('created_at', { ascending: false })
        .limit(50);

      if (!normErr && Array.isArray(normRows) && normRows.length > 0) {
        const mapped = normRows.map(r => ({
          id: r.metadata?.legacyId || r.id,
          type: r.scope || 'all',
          title: r.title,
          message: r.message,
          entityId: r.metadata?.entityId || null,
          link: r.metadata?.link || '/admin',
          isRead: Boolean(r.is_read),
          createdAt: r.created_at
        }));
        if (typeof window !== 'undefined') {
          localStorage.setItem(NOTIFICATIONS_STORAGE_KEY, JSON.stringify(mapped));
        }
        return mapped;
      }

      // 2. Fallback to legacy id_card_settings JSON store until backfill migration is run
      const { data: row } = await supabase
        .from('id_card_settings')
        .select('academic_session')
        .eq('id', 'store_admin_notifications')
        .maybeSingle();

      if (row?.academic_session) {
        const parsed = JSON.parse(row.academic_session);
        if (Array.isArray(parsed) && parsed.length > 0) {
          if (typeof window !== 'undefined') {
            localStorage.setItem(NOTIFICATIONS_STORAGE_KEY, JSON.stringify(parsed));
          }
          return parsed;
        }
      }
    }
  } catch (_) {}
  return getAdminNotifications();
}

export function getAdminNotifications() {
  if (typeof window === 'undefined') return INITIAL_NOTIFICATIONS;
  try {
    const raw = localStorage.getItem(NOTIFICATIONS_STORAGE_KEY);
    if (!raw) {
      localStorage.setItem(NOTIFICATIONS_STORAGE_KEY, JSON.stringify(INITIAL_NOTIFICATIONS));
      return INITIAL_NOTIFICATIONS;
    }
    return JSON.parse(raw);
  } catch (err) {
    console.warn('Error reading admin notifications:', err);
    return INITIAL_NOTIFICATIONS;
  }
}

export function addAdminNotification({ type, title, message, entityId = null, link = '/admin' }) {
  const notifs = getAdminNotifications();
  const newNotif = {
    id: `notif-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    type,
    title,
    message,
    entityId,
    link,
    isRead: false,
    createdAt: new Date().toISOString()
  };

  const updated = [newNotif, ...notifs];
  if (typeof window !== 'undefined') {
    localStorage.setItem(NOTIFICATIONS_STORAGE_KEY, JSON.stringify(updated));
    window.dispatchEvent(new CustomEvent('nacos_notification_added', { detail: newNotif }));
  }

  // Non-blocking background sync to Supabase (legacy JSON store + normalized ADR-002 table)
  try {
    if (supabase) {
      const nowIso = new Date().toISOString();
      supabase.from('id_card_settings').upsert({
        id: 'store_admin_notifications',
        academic_session: JSON.stringify(updated),
        updated_at: nowIso
      }).then(() => {}).catch(() => {});

      supabase.from('admin_notifications').insert({
        scope: type || 'all',
        title,
        message,
        severity: 'info',
        is_read: false,
        metadata: { legacyId: newNotif.id, entityId, link },
        created_at: nowIso,
        updated_at: nowIso
      }).then(() => {}).catch(() => {});
    }
  } catch (_) {}

  return newNotif;
}

export function markNotificationRead(id) {
  const notifs = getAdminNotifications();
  const updated = notifs.map(n => n.id === id ? { ...n, isRead: true } : n);
  if (typeof window !== 'undefined') {
    localStorage.setItem(NOTIFICATIONS_STORAGE_KEY, JSON.stringify(updated));
    window.dispatchEvent(new Event('nacos_notifications_updated'));
  }

  // Non-blocking background sync to Supabase
  try {
    if (supabase) {
      supabase.from('id_card_settings').upsert({
        id: 'store_admin_notifications',
        academic_session: JSON.stringify(updated),
        updated_at: new Date().toISOString()
      }).then(() => {}).catch(() => {});
    }
  } catch (_) {}

  return updated;
}

export function markAllNotificationsRead() {
  const notifs = getAdminNotifications();
  const updated = notifs.map(n => ({ ...n, isRead: true }));
  if (typeof window !== 'undefined') {
    localStorage.setItem(NOTIFICATIONS_STORAGE_KEY, JSON.stringify(updated));
    window.dispatchEvent(new Event('nacos_notifications_updated'));
  }

  // Non-blocking background sync to Supabase
  try {
    if (supabase) {
      supabase.from('id_card_settings').upsert({
        id: 'store_admin_notifications',
        academic_session: JSON.stringify(updated),
        updated_at: new Date().toISOString()
      }).then(() => {}).catch(() => {});
    }
  } catch (_) {}

  return updated;
}

export function getUnreadNotificationCount() {
  const notifs = getAdminNotifications();
  return notifs.filter(n => !n.isRead).length;
}
