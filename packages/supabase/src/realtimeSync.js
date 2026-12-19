/**
 * realtimeSync.js
 * Centralized, minimal-egress cross-origin & cross-device Realtime synchronization bus.
 *
 * Bridges Admin Dashboards (portal-admin, website-admin, upskill-admin, electra-admin)
 * and User Apps (portal, website, upskill-hub, electra) across different ports, subdomains,
 * and devices using a single multiplexed Supabase Realtime channel (Broadcast + Postgres Changes),
 * plus same-origin BroadcastChannel and in-tab CustomEvents.
 */

import { supabase, isSupabaseConfigured } from './client.js';

const CHANNEL_NAME = 'nacos-global-mirror-v1';
const BROADCAST_EVENT = 'nacos_mirror_sync';
const SAME_ORIGIN_BC_NAME = 'nacos_same_origin_mirror_v1';

const TOPIC_TO_DOM_EVENTS = {
  'id-card-settings': ['nacos_id_card_settings_updated'],
  'dues-settings': ['nacos_dues_settings_updated'],
  'academic-settings': ['nacos_academic_session_changed', 'nacos_academic_semester_changed'],
  'courses': ['nacos_courses_updated'],
  'notices': ['nacos_notices_updated'],
  'events': ['nacos_website_events_updated'],
  'news': ['nacos_news_updated', 'nacos_website_articles_updated'],
  'gallery': ['nacos_website_gallery_updated'],
  'homepage-cms': ['nacos_homepage_cms_updated'],
  'student-clearance': ['nacos_student_cache_invalidated']
};

let _mirrorChannel = null;
let _channelReady = false;
let _pendingBroadcasts = [];
let _sameOriginBc = null;
let _initialized = false;
const _recentNonces = new Set();

function makeNonce() {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

function rememberNonce(nonce) {
  if (!nonce) return false;
  if (_recentNonces.has(nonce)) return true;
  _recentNonces.add(nonce);
  if (_recentNonces.size > 200) {
    const first = _recentNonces.values().next().value;
    _recentNonces.delete(first);
  }
  return false;
}

/**
 * Applies incoming authoritative payload directly to local storage caches
 * and dispatches targeted DOM events so @nacos/state & active views update in-place.
 */
function applyIncomingMirrorUpdate(topic, detail = null, nonce = null) {
  if (typeof window === 'undefined') return;
  if (nonce && rememberNonce(nonce)) return;

  try {
    if (topic === 'id-card-settings' && detail && typeof detail === 'object') {
      if (detail.id_card_fee != null && !isNaN(Number(detail.id_card_fee))) {
        const prevRaw = localStorage.getItem('nacos_id_settings_db');
        let prev = {};
        try { prev = prevRaw ? JSON.parse(prevRaw) : {}; } catch (_) {}
        const merged = {
          ...prev,
          ...detail,
          id: 'default',
          id_card_fee: Number(detail.id_card_fee)
        };
        localStorage.setItem('nacos_id_settings_db', JSON.stringify(merged));
        detail = merged;
      }
      // Clear stale sessionStorage clearance summaries so totalPayable recalculates immediately
      clearSessionClearanceStorage();
    } else if (topic === 'dues-settings' && detail && typeof detail === 'object') {
      const amt = detail.dues_amount ?? detail.id_card_fee;
      if (amt != null && !isNaN(Number(amt))) {
        const prevRaw = localStorage.getItem('nacos_dues_settings_db');
        let prev = {};
        try { prev = prevRaw ? JSON.parse(prevRaw) : {}; } catch (_) {}
        const merged = {
          ...prev,
          ...detail,
          id: 'dues',
          dues_amount: Number(amt)
        };
        localStorage.setItem('nacos_dues_settings_db', JSON.stringify(merged));
        detail = merged;
      }
      clearSessionClearanceStorage();
    } else if (topic === 'academic-settings') {
      clearSessionClearanceStorage();
    }
  } catch (_) {}

  const domEvents = TOPIC_TO_DOM_EVENTS[topic] || [];
  domEvents.forEach((evtName) => {
    try {
      window.dispatchEvent(new CustomEvent(evtName, { detail }));
    } catch (_) {}
  });

  // Whenever fees or academic parameters change, also notify student clearance listeners
  if (topic === 'id-card-settings' || topic === 'dues-settings') {
    try {
      window.dispatchEvent(new CustomEvent('nacos_student_cache_invalidated', { detail: { reason: topic } }));
    } catch (_) {}
  }
}

function clearSessionClearanceStorage() {
  if (typeof window === 'undefined' || !window.sessionStorage) return;
  try {
    Object.keys(sessionStorage).forEach((key) => {
      if (key.startsWith('nacos_cache_student_clearance_')) {
        sessionStorage.removeItem(key);
      }
    });
  } catch (_) {}
}

function handleIdCardSettingsRowChange(payload) {
  const row = payload?.new || payload?.old;
  const rowId = row?.id;
  if (!rowId) return;

  if (rowId === 'default') {
    const next = payload?.new
      ? {
          id: 'default',
          id_card_fee: payload.new.id_card_fee != null ? Number(payload.new.id_card_fee) : undefined,
          academic_session: payload.new.academic_session,
          academic_semester:
            payload.new.academic_semester ||
            payload.new.payload?.academic_semester ||
            payload.new.payload?.active_semester,
          is_application_open: payload.new.is_application_open ?? true,
          updated_at: payload.new.updated_at || new Date().toISOString()
        }
      : null;
    applyIncomingMirrorUpdate('id-card-settings', next);
  } else if (rowId === 'dues') {
    const next = payload?.new
      ? {
          id: 'dues',
          dues_amount: payload.new.id_card_fee != null ? Number(payload.new.id_card_fee) : undefined,
          academic_session: payload.new.academic_session,
          is_open: payload.new.is_application_open ?? true,
          updated_at: payload.new.updated_at || new Date().toISOString()
        }
      : null;
    applyIncomingMirrorUpdate('dues-settings', next);
  } else if (rowId === 'store_academic_session_config') {
    applyIncomingMirrorUpdate('academic-settings', payload?.new || null);
  } else if (rowId === 'store_events') {
    applyIncomingMirrorUpdate('events', null);
  } else if (rowId === 'store_news') {
    applyIncomingMirrorUpdate('news', null);
  } else if (rowId === 'store_gallery') {
    applyIncomingMirrorUpdate('gallery', null);
  } else if (rowId === 'store_portal_notices') {
    applyIncomingMirrorUpdate('notices', null);
  } else if (rowId === 'store_homepage_cms' || rowId === 'store_hero_slides') {
    applyIncomingMirrorUpdate('homepage-cms', null);
  }
}

function handlePaymentFeesRowChange(payload) {
  const row = payload?.new || payload?.old;
  const feeKey = String(row?.fee_key || '').toLowerCase();
  if (feeKey === 'id_card' || feeKey === 'idcard') {
    applyIncomingMirrorUpdate(
      'id-card-settings',
      payload?.new?.amount != null
        ? {
            id: 'default',
            id_card_fee: Number(payload.new.amount),
            academic_session: payload.new.academic_session,
            is_application_open: payload.new.is_active ?? true,
            updated_at: payload.new.updated_at || new Date().toISOString()
          }
        : null
    );
  } else if (feeKey === 'departmental_dues' || feeKey === 'dues') {
    applyIncomingMirrorUpdate(
      'dues-settings',
      payload?.new?.amount != null
        ? {
            id: 'dues',
            dues_amount: Number(payload.new.amount),
            academic_session: payload.new.academic_session,
            is_open: payload.new.is_active ?? true,
            updated_at: payload.new.updated_at || new Date().toISOString()
          }
        : null
    );
  }
}

/**
 * Initializes the single multiplexed Realtime mirror channel in browser environments.
 * Safe and idempotent to call multiple times.
 */
export function initRealtimeMirrorSync() {
  if (typeof window === 'undefined') return;
  if (_initialized) return;
  _initialized = true;

  // 1. Same-origin cross-tab BroadcastChannel
  if (typeof BroadcastChannel !== 'undefined') {
    try {
      _sameOriginBc = new BroadcastChannel(SAME_ORIGIN_BC_NAME);
      _sameOriginBc.onmessage = (event) => {
        const { topic, detail, nonce } = event?.data || {};
        if (topic) {
          applyIncomingMirrorUpdate(topic, detail, nonce);
        }
      };
    } catch (_) {}
  }

  // 2. Cross-origin / cross-subdomain / cross-device Supabase Realtime channel
  if (!isSupabaseConfigured || !supabase) return;

  try {
    _mirrorChannel = supabase
      .channel(CHANNEL_NAME, {
        config: {
          broadcast: { self: false, ack: false }
        }
      })
      .on('broadcast', { event: BROADCAST_EVENT }, (msg) => {
        const { topic, detail, nonce } = msg?.payload || {};
        if (topic) {
          applyIncomingMirrorUpdate(topic, detail, nonce);
        }
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'id_card_settings', filter: 'id=eq.default' }, handleIdCardSettingsRowChange)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'id_card_settings', filter: 'id=eq.dues' }, handleIdCardSettingsRowChange)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'id_card_settings', filter: 'id=eq.store_academic_session_config' }, handleIdCardSettingsRowChange)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'payment_fees' }, handlePaymentFeesRowChange)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'academic_settings' }, (p) =>
        applyIncomingMirrorUpdate('academic-settings', p?.new || null)
      )
      .on('postgres_changes', { event: '*', schema: 'public', table: 'courses' }, () =>
        applyIncomingMirrorUpdate('courses', null)
      )
      .on('postgres_changes', { event: '*', schema: 'public', table: 'announcements' }, () =>
        applyIncomingMirrorUpdate('notices', null)
      )
      .on('postgres_changes', { event: '*', schema: 'public', table: 'website_events' }, () =>
        applyIncomingMirrorUpdate('events', null)
      )
      .on('postgres_changes', { event: '*', schema: 'public', table: 'news_articles' }, () =>
        applyIncomingMirrorUpdate('news', null)
      )
      .on('postgres_changes', { event: '*', schema: 'public', table: 'website_gallery' }, () =>
        applyIncomingMirrorUpdate('gallery', null)
      )
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          _channelReady = true;
          if (_pendingBroadcasts.length > 0) {
            const queue = [..._pendingBroadcasts];
            _pendingBroadcasts = [];
            queue.forEach((item) => {
              try {
                _mirrorChannel.send({
                  type: 'broadcast',
                  event: BROADCAST_EVENT,
                  payload: item
                });
              } catch (_) {}
            });
          }
        } else if (status === 'CLOSED' || status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          _channelReady = false;
        }
      });
  } catch (err) {
    console.debug('[RealtimeMirror] Subscription notice:', err);
  }
}

/**
 * Publishes an admin mutation immediately to:
 * 1. Current tab (in-place update + cache invalidation)
 * 2. Other same-origin tabs (BroadcastChannel)
 * 3. All user/admin apps across subdomains, ports, and devices (Supabase Realtime Broadcast)
 */
export function publishRealtimeSync(topic, detail = null) {
  if (!topic) return;
  const nonce = makeNonce();

  if (typeof window !== 'undefined') {
    initRealtimeMirrorSync();
    // Apply locally first (and record nonce so echo is ignored)
    applyIncomingMirrorUpdate(topic, detail, nonce);

    if (_sameOriginBc) {
      try {
        _sameOriginBc.postMessage({ topic, detail, nonce, ts: Date.now() });
      } catch (_) {}
    }
  }

  if (isSupabaseConfigured && supabase) {
    const messagePayload = { topic, detail, nonce, ts: Date.now() };
    if (_mirrorChannel && _channelReady) {
      try {
        _mirrorChannel.send({
          type: 'broadcast',
          event: BROADCAST_EVENT,
          payload: messagePayload
        });
      } catch (_) {}
    } else if (typeof window !== 'undefined') {
      _pendingBroadcasts.push(messagePayload);
    } else {
      // Server-side one-shot broadcast support (e.g., from API endpoint)
      try {
        const tempChannel = supabase.channel(CHANNEL_NAME, {
          config: { broadcast: { self: false, ack: false } }
        });
        tempChannel.subscribe((status) => {
          if (status === 'SUBSCRIBED') {
            tempChannel
              .send({
                type: 'broadcast',
                event: BROADCAST_EVENT,
                payload: messagePayload
              })
              .finally(() => {
                try { supabase.removeChannel(tempChannel); } catch (_) {}
              });
          }
        });
      } catch (_) {}
    }
  }
}

// Auto-initialize in browser contexts so every app listening to @nacos/supabase receives live updates
if (typeof window !== 'undefined') {
  initRealtimeMirrorSync();
}
