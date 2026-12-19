import { supabase } from './client.js';

const ADMIN_SESSION_STORAGE_KEY = 'nacos_website_admin_session';
const PORTAL_ADMIN_SESSION_KEY = 'nacos_portal_admin_session';
const ONE_HOUR_MS = 60 * 60 * 1000; // Strict 60-minute session lifetime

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

export const AVAILABLE_ADMIN_FEATURES = [
  // Website CMS Granular Features
  { key: 'feature:news', label: 'News & Journal Management', platform: 'website', description: 'Draft, publish, edit, and categorize departmental news and articles' },
  { key: 'feature:events', label: 'Event Management & Flyers', platform: 'website', description: 'Schedule departmental hackathons, tech conferences, mixers, and event flyers' },
  { key: 'feature:media_library', label: 'Media Asset Library', platform: 'website', description: 'Upload and manage Cloudinary media assets, folders, and banners' },
  { key: 'feature:gallery', label: 'Campus Gallery', platform: 'website', description: 'Curate campus photos, lab images, and student life gallery collections' },
  { key: 'feature:yellow_pages', label: 'Yellow Pages Directory', platform: 'website', description: 'Review, approve, and manage indigenous student business listings' },
  { key: 'feature:campus_clubs', label: 'Campus Clubs & Communities', platform: 'website', description: 'Manage departmental student tech clubs, affiliations, and community leaders' },
  { key: 'feature:spiritual_life', label: 'Spiritual Life & Fellowships', platform: 'website', description: 'Publish and manage campus Christian fellowship and prayer group details' },
  { key: 'feature:alumni_management', label: 'Alumni Network & Spotlights', platform: 'website', description: 'Approve alumni memberships, highlight hall of fame, and spotlight graduates' },
  { key: 'feature:executives', label: 'NACOS Executives Directory', platform: 'website', description: 'Update executive council members, department leaders, and tenure rosters' },
  { key: 'feature:administration', label: 'Department Administration', platform: 'website', description: 'Manage HOD, Faculty, Staff Advisers, and administrative profiles' },
  { key: 'feature:homepage', label: 'Homepage & Hero Carousel', platform: 'website', description: 'Edit homepage hero slides, announcement badges, and featured spotlight sections' },
  { key: 'feature:website_settings', label: 'Website Settings & Configuration', platform: 'website', description: 'Configure site-wide preferences, contact mailboxes, and SEO metadata' },

  // Portal Features
  { key: 'feature:student_registry', label: 'Student Registry & Profiles', platform: 'portal', description: 'Search, verify, and manage departmental student profiles' },
  { key: 'feature:results_management', label: 'Results & Grades (Course Adviser)', platform: 'portal', description: 'Upload, compute CGPA, and approve semester student results' },
  { key: 'feature:id_management', label: 'ID Card Applications & Verification', platform: 'portal', description: 'Review student ID applications, approve, and generate official cards' },
  { key: 'feature:resource_management', label: 'Academic Resource Hub (Backblaze B2)', platform: 'shared', description: 'Upload, manage handouts, past questions, and video courses in B2' },
  { key: 'feature:course_management', label: 'Academic Curriculum & Courses', platform: 'portal', description: 'Manage course units, semester allocations, and curriculum' },
  { key: 'feature:election_management', label: 'Elections & Ballot Vetting (Electra)', platform: 'electra', description: 'Configure departmental elections, vet candidates, monitor ballots' }
];

export const PERMISSION_ALIASES = {
  // News
  'main_website.news': ['main_website.news', 'feature:news', 'news', 'feature:news_events'],
  'feature:news': ['main_website.news', 'feature:news', 'news'],
  'news': ['main_website.news', 'feature:news', 'news'],

  // Events
  'main_website.events': ['main_website.events', 'feature:events', 'events', 'feature:news_events'],
  'feature:events': ['main_website.events', 'feature:events', 'events'],
  'events': ['main_website.events', 'feature:events', 'events'],

  // Combined legacy news_events
  'feature:news_events': ['main_website.news', 'main_website.events', 'feature:news_events', 'feature:news', 'feature:events', 'news', 'events'],

  // Media Library
  'main_website.media': ['main_website.media', 'feature:media', 'feature:media_library', 'media'],
  'feature:media': ['main_website.media', 'feature:media', 'feature:media_library', 'media'],
  'feature:media_library': ['main_website.media', 'feature:media', 'feature:media_library', 'media'],
  'media': ['main_website.media', 'feature:media', 'feature:media_library', 'media'],

  // Campus Gallery
  'main_website.gallery': ['main_website.gallery', 'feature:gallery', 'gallery'],
  'feature:gallery': ['main_website.gallery', 'feature:gallery', 'gallery'],
  'gallery': ['main_website.gallery', 'feature:gallery', 'gallery'],

  // Yellow Pages
  'main_website.yellow_pages': ['main_website.yellow_pages', 'feature:yellow_pages', 'yellow_pages'],
  'feature:yellow_pages': ['main_website.yellow_pages', 'feature:yellow_pages', 'yellow_pages'],
  'yellow_pages': ['main_website.yellow_pages', 'feature:yellow_pages', 'yellow_pages'],

  // Campus Clubs
  'main_website.clubs': ['main_website.clubs', 'feature:campus_clubs', 'feature:clubs', 'clubs'],
  'feature:campus_clubs': ['main_website.clubs', 'feature:campus_clubs', 'feature:clubs', 'clubs'],
  'feature:clubs': ['main_website.clubs', 'feature:campus_clubs', 'feature:clubs', 'clubs'],
  'clubs': ['main_website.clubs', 'feature:campus_clubs', 'feature:clubs', 'clubs'],

  // Spiritual Life
  'main_website.spiritual': ['main_website.spiritual', 'main_website.spiritual_life', 'feature:spiritual_life', 'main_website.clubs', 'feature:campus_clubs', 'spiritual_life'],
  'main_website.spiritual_life': ['main_website.spiritual', 'main_website.spiritual_life', 'feature:spiritual_life', 'main_website.clubs', 'feature:campus_clubs', 'spiritual_life'],
  'feature:spiritual_life': ['main_website.spiritual', 'main_website.spiritual_life', 'feature:spiritual_life', 'main_website.clubs', 'feature:campus_clubs', 'spiritual_life'],
  'spiritual_life': ['main_website.spiritual', 'main_website.spiritual_life', 'feature:spiritual_life', 'main_website.clubs', 'feature:campus_clubs', 'spiritual_life'],

  // Alumni Network
  'main_website.alumni': ['main_website.alumni', 'feature:alumni', 'feature:alumni_management', 'alumni'],
  'feature:alumni': ['main_website.alumni', 'feature:alumni', 'feature:alumni_management', 'alumni'],
  'feature:alumni_management': ['main_website.alumni', 'feature:alumni', 'feature:alumni_management', 'alumni'],
  'alumni': ['main_website.alumni', 'feature:alumni', 'feature:alumni_management', 'alumni'],

  // Executives
  'main_website.executives': ['main_website.executives', 'feature:executives', 'main_website.homepage', 'executives'],
  'feature:executives': ['main_website.executives', 'feature:executives', 'main_website.homepage', 'executives'],
  'executives': ['main_website.executives', 'feature:executives', 'main_website.homepage', 'executives'],

  // Administration
  'main_website.administration': ['main_website.administration', 'feature:administration', 'main_website.homepage', 'administration'],
  'feature:administration': ['main_website.administration', 'feature:administration', 'main_website.homepage', 'administration'],
  'administration': ['main_website.administration', 'feature:administration', 'main_website.homepage', 'administration'],

  // Homepage Content & Hero Carousel
  'main_website.homepage': ['main_website.homepage', 'feature:homepage', 'homepage'],
  'feature:homepage': ['main_website.homepage', 'feature:homepage', 'homepage'],
  'homepage': ['main_website.homepage', 'feature:homepage', 'homepage'],

  // Website Settings
  'main_website.settings': ['main_website.settings', 'feature:website_settings', 'feature:settings', 'settings'],
  'feature:website_settings': ['main_website.settings', 'feature:website_settings', 'feature:settings', 'settings'],
  'settings': ['main_website.settings', 'feature:website_settings', 'feature:settings', 'settings'],

  // View / Audit Trail
  'main_website.view': ['main_website.view', 'view', 'feature:audit_logs', 'audit_logs'],
  'feature:audit_logs': ['main_website.view', 'feature:audit_logs', 'audit_logs'],

  // Portal Features
  'student_portal.students': ['student_portal.students', 'feature:student_registry', 'students'],
  'feature:student_registry': ['student_portal.students', 'feature:student_registry', 'students'],
  'student_portal.results': ['student_portal.results', 'feature:results_management', 'results'],
  'feature:results_management': ['student_portal.results', 'feature:results_management', 'results'],
  'student_portal.id_cards': ['student_portal.id_cards', 'feature:id_management', 'id_cards'],
  'feature:id_management': ['student_portal.id_cards', 'feature:id_management', 'id_cards'],
  'student_portal.courses': ['student_portal.courses', 'feature:course_management', 'courses'],
  'feature:course_management': ['student_portal.courses', 'feature:course_management', 'courses'],
  'student_portal.resources': ['student_portal.resources', 'feature:resource_management', 'resources'],
  'feature:resource_management': ['student_portal.resources', 'feature:resource_management', 'resources'],

  // Electoral
  'feature:election_management': ['feature:election_management', 'elections']
};

/**
 * Record an administrative action in the audit log
 */
export async function recordAdminAction(action, resourceType, resourceId = null, details = {}) {
  const session = getWebsiteAdminSession() || getPortalAdminSession();
  const entry = {
    id: `audit-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    user_id: session?.user_id || session?.id || null,
    admin_email: session?.email || 'system@nacosfuto.com.ng',
    scope: session?.scope || 'main_website',
    action,
    resource_type: resourceType,
    resource_id: resourceId,
    details,
    created_at: new Date().toISOString()
  };

  try {
    if (supabase) {
      await supabase.from('admin_audit_logs').insert([entry]);
    }
  } catch (err) {
    // Audit table may be optional
  }

  return entry;
}

/**
 * Retrieve administrative audit logs
 */
export async function getAdminAuditLogs(scope = 'main_website', limit = 50) {
  try {
    if (supabase) {
      const { data, error } = await supabase
        .from('admin_audit_logs')
        .select('id, admin_id, admin_email, action, details, ip_address, created_at')
        .order('created_at', { ascending: false })
        .limit(limit);

      if (!error && Array.isArray(data)) {
        return data;
      }
    }
  } catch (err) {}
  return [];
}

// =============================================================================
// STRICT 1-HOUR SESSION MANAGEMENT HELPERS
// =============================================================================

function isSessionExpired(session) {
  if (!session) return true;
  const now = Date.now();

  // 1. Check explicit expires_at timestamp
  if (session.expires_at) {
    const exp = typeof session.expires_at === 'number' ? session.expires_at : new Date(session.expires_at).getTime();
    if (now >= exp) return true;
  }

  // 2. Check logged_in_at fallback (max 1 hour)
  if (session.logged_in_at) {
    const loggedIn = new Date(session.logged_in_at).getTime();
    if (now - loggedIn >= ONE_HOUR_MS) return true;
  }

  return false;
}

function clearAdminStorage() {
  if (typeof window === 'undefined') return;
  try {
    localStorage.removeItem(ADMIN_SESSION_STORAGE_KEY);
    localStorage.removeItem(PORTAL_ADMIN_SESSION_KEY);
    localStorage.removeItem('nacos_portal_admin_last_activity');
    sessionStorage.removeItem(ADMIN_SESSION_STORAGE_KEY);
    sessionStorage.removeItem(PORTAL_ADMIN_SESSION_KEY);
  } catch (_) {}
}

/**
 * Retrieve current active verified website admin session.
 * Automatically evicts and clears storage if session has exceeded 1 hour.
 */
export function getWebsiteAdminSession() {
  if (typeof window === 'undefined') return null;
  const stored = localStorage.getItem(ADMIN_SESSION_STORAGE_KEY);
  if (!stored) return null;

  try {
    const session = JSON.parse(stored);
    if (!session) return null;

    // Strict 1-hour session lifetime enforcement
    if (isSessionExpired(session)) {
      clearAdminStorage();
      return null;
    }

    if (session.scope === 'main_website' || session.scope === 'super_admin' || session.role === 'super_admin' || session.role === 'website_admin') {
      return session;
    }
  } catch (e) {
    clearAdminStorage();
  }

  return null;
}

/**
 * Retrieve current active verified portal admin session.
 * Automatically evicts and clears storage if session has exceeded 1 hour.
 */
export function getPortalAdminSession() {
  if (typeof window === 'undefined') return null;
  const stored = localStorage.getItem(PORTAL_ADMIN_SESSION_KEY);
  if (!stored) return null;

  try {
    const session = JSON.parse(stored);
    if (!session) return null;

    // Strict 1-hour session lifetime enforcement
    if (isSessionExpired(session)) {
      clearAdminStorage();
      return null;
    }

    const isPortalAllowed = 
      session.scope === 'student_portal' || 
      session.scope === 'portal' ||
      session.scope === 'all' ||
      session.scope === 'super_admin' || 
      session.scope === 'electoral_admin' || 
      session.scope === 'electra_admin' || 
      session.scope === 'electra' || 
      session.role === 'super_admin' || 
      session.role === 'portal_admin' || 
      session.role === 'course_adviser' || 
      session.role === 'hod' || 
      session.role === 'dean' || 
      session.role === 'admin' || 
      session.role === 'electoral_admin' || 
      session.role === 'isec_admin' || 
      session.is_super_admin === true;

    if (isPortalAllowed) {
      return session;
    }
  } catch (e) {
    clearAdminStorage();
  }

  return null;
}

/**
 * Re-validates active session against server/database.
 * Ensures that if an admin was suspended or deleted in the database,
 * active client sessions lose privileges immediately.
 */
export async function verifyLiveAdminSession(targetPlatform = 'website') {
  const session = targetPlatform === 'website' ? getWebsiteAdminSession() : getPortalAdminSession();
  if (!session) return { valid: false, error: 'No active session.' };

  const storageKey = targetPlatform === 'website' ? ADMIN_SESSION_STORAGE_KEY : PORTAL_ADMIN_SESSION_KEY;

  // 1. Verify exclusively via server endpoint (admin_scopes is service_role only under locked-down RLS)
  try {
    const token = session.token;
    const res = await fetch('/api/admin/auth/verify-session', {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {})
      },
      body: JSON.stringify({ token })
    });

    if (res.ok) {
      const data = await res.json();
      if (!data.valid) {
        clearAdminStorage();
        return { valid: false, error: data.error || 'Session revoked by administrator.' };
      }
      if (data.admin) {
        const updated = { ...session, ...data.admin };
        try {
          localStorage.setItem(storageKey, JSON.stringify(updated));
          if (typeof window !== 'undefined') {
            window.dispatchEvent(new CustomEvent('nacos_admin_session_updated', { detail: updated }));
          }
        } catch (_) {}
        return { valid: true, admin: updated };
      }
      return { valid: true, admin: data.admin || session };
    }

    if (res.status === 401 || res.status === 403) {
      clearAdminStorage();
      return { valid: false, error: 'Session expired or revoked by administrator.' };
    }
  } catch (_) {
    // Transient network error: preserve existing client session instead of kicking out valid admins
  }

  return { valid: true, admin: session, degraded: true };
}

// =============================================================================
// DATABASE-BACKED LOGIN IMPLEMENTATIONS
// =============================================================================

/**
 * Authenticates Website Administrator via real database credentials.
 * Issues strict 1-hour session token and persists to localStorage.
 */
export async function loginWebsiteAdmin(email, password) {
  if (!email || !password) {
    return { error: 'Please provide both email address and administrative password.' };
  }

  const cleanEmail = email.trim().toLowerCase();

  // Server-only authentication endpoint (admin_scopes is service_role only under locked-down RLS)
  try {
    const res = await fetch('/api/admin/auth/login', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: cleanEmail, password, targetPlatform: 'website' })
    });

    const data = await res.json().catch(() => ({}));
    if (res.ok && data.success && data.session) {
      localStorage.setItem(ADMIN_SESSION_STORAGE_KEY, JSON.stringify(data.session));
      await recordAdminAction('login', 'admin_session', data.session.id, {
        email: data.session.email,
        role: data.session.role,
        scope: data.session.scope
      });
      return { success: true, admin: data.session, session: data.session };
    }

    return { error: data.error || 'Invalid administrative credentials. Access restricted to authorized NACOS administrators.' };
  } catch (err) {
    return { error: err?.message || 'Authentication service is currently unreachable.' };
  }
}

/**
 * Authenticates Student Portal / Electra Administrator via real database credentials.
 * Issues strict 1-hour session token and persists to localStorage.
 */
export async function loginPortalAdmin(email, password) {
  if (!email || !password) {
    return { error: 'Please provide both email address and administrative password.' };
  }

  const cleanEmail = email.trim().toLowerCase();

  // Server-only authentication endpoint (admin_scopes is service_role only under locked-down RLS)
  try {
    const fetchOptions = {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: cleanEmail, password, targetPlatform: 'portal' })
    };
    if (typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function') {
      fetchOptions.signal = AbortSignal.timeout(8000);
    }
    const res = await fetch('/api/admin/auth/login', fetchOptions);

    const data = await res.json().catch(() => ({}));
    if (res.ok && data.success && data.session) {
      localStorage.setItem(PORTAL_ADMIN_SESSION_KEY, JSON.stringify(data.session));
      localStorage.setItem('nacos_portal_admin_last_activity', Date.now().toString());
      return { success: true, session: data.session, admin: data.session };
    }

    return { error: data.error || 'Invalid administrative credentials. Access restricted to authorized NACOS administrators.' };
  } catch (err) {
    return { error: err?.message || 'Authentication service is currently unreachable.' };
  }
}

/**
 * Terminate website admin session and evict stored state
 */
export async function logoutWebsiteAdmin() {
  const session = getWebsiteAdminSession();
  if (session) {
    await recordAdminAction('logout', 'admin_session', session.id);
  }
  clearAdminStorage();
  try {
    if (supabase) await supabase.auth.signOut();
  } catch (_) {}
  return { success: true };
}

/**
 * Terminate portal admin session and evict stored state
 */
export async function logoutPortalAdmin() {
  clearAdminStorage();
  try {
    if (supabase) await supabase.auth.signOut();
  } catch (_) {}
  return { success: true };
}

// =============================================================================
// PERMISSIONS HELPERS
// =============================================================================

export function hasPermission(admin, permission) {
  if (!admin) return false;
  if (isSuperAdminScope(admin)) return true;

  const perms = Array.isArray(admin.permissions) ? admin.permissions : [];
  if (perms.includes('*') || perms.includes('all')) return true;

  if (!permission || permission === 'main_website.view' || permission === 'dashboard') {
    return true;
  }

  // Exact match
  if (perms.includes(permission)) return true;

  // Direct check: Does user have permission or any equivalent alias of permission?
  const targetEquivalents = PERMISSION_ALIASES[permission] || [permission];
  if (targetEquivalents.some(eq => perms.includes(eq))) return true;

  // Reverse check: For each granted permission, does it expand to permission?
  for (const granted of perms) {
    const grantedEquivalents = PERMISSION_ALIASES[granted];
    if (grantedEquivalents && grantedEquivalents.includes(permission)) {
      return true;
    }
  }

  return false;
}

export function hasAdminFeature(admin, featureKey) {
  return hasPermission(admin, featureKey);
}

// =============================================================================
// SUPER ADMIN USER MANAGEMENT OPERATIONS (Database-Backed)
// =============================================================================

/**
 * Retrieve all administrators across all scopes directly from Supabase
 */
/**
 * Super Admin: Fetch all administrators from database
 */
export async function superAdminGetAdmins() {
  const current = getWebsiteAdminSession() || getPortalAdminSession();
  const token = current?.token || current?.id;
  const requesterEmail = current?.email;

  // Server-only endpoint (admin_scopes is service_role only under locked-down RLS)
  try {
    const url = new URL('/api/admin/users', typeof window !== 'undefined' ? window.location.origin : 'http://localhost');
    if (requesterEmail) url.searchParams.set('requesterEmail', requesterEmail);

    const res = await fetch(url.toString(), {
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {})
      }
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok && Array.isArray(data.admins)) {
      return { success: true, admins: data.admins };
    }
    return { success: false, admins: [], error: data.error || `Failed to load administrators (${res.status}).` };
  } catch (err) {
    return { success: false, admins: [], error: err?.message || 'Unable to reach admin service.' };
  }
}

/**
 * Super Admin: Create and Provision a New Administrator in Database + Send Resend Email
 */
export async function superAdminCreateAdmin({ email, fullName, role = 'website_admin', permissions, scope = 'main_website', assigned_level = 'all', initialPassword = '', password = '' }) {
  const current = getWebsiteAdminSession() || getPortalAdminSession();
  const token = current?.token || current?.id;
  const requesterEmail = current?.email;

  if (!email || !fullName) {
    return { error: 'Email and Full Name are required.' };
  }

  const plainPassword = String(initialPassword || password || '').trim();
  if (!plainPassword || plainPassword.length < 6) {
    return { error: 'Initial administrator password is required (minimum 6 characters).' };
  }

  // Pre-check caller authority
  if (!isSuperAdminScope(current)) {
    return { error: 'Unauthorized: Super Administrator privileges required.' };
  }

  const cleanEmail = email.trim().toLowerCase();
  const cleanName = fullName.trim();
  const cleanLevel = String(assigned_level || 'all').toLowerCase().replace(' level', '');

  // 1. Try serverless endpoint first
  try {
    const res = await fetch('/api/admin/users/create', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {})
      },
      body: JSON.stringify({
        token,
        requesterEmail,
        email: cleanEmail,
        fullName: cleanName,
        role,
        scope,
        assignedLevel: cleanLevel,
        permissions,
        initialPassword: plainPassword,
        password: plainPassword
      })
    });

    const data = await res.json().catch(() => ({}));
    if (res.ok && data.success) {
      return { success: true, admin: data.admin, message: data.message };
    }
    return { error: data.error || `Failed to create administrator (${res.status}).` };
  } catch (err) {
    return { error: err?.message || 'Admin service is currently unreachable.' };
  }
}

export const superAdminInviteAdmin = superAdminCreateAdmin;

/**
 * Super Admin: Toggle Active / Suspended Status in Database
 */
export async function superAdminToggleAdmin(adminIdOrEmail, isActive) {
  const current = getWebsiteAdminSession() || getPortalAdminSession();
  const token = current?.token || current?.id;
  const requesterEmail = current?.email;

  // Server-only endpoint (admin_scopes is service_role only under locked-down RLS)
  try {
    const res = await fetch('/api/admin/users/status', {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {})
      },
      body: JSON.stringify({ adminId: adminIdOrEmail, isActive, token, requesterEmail })
    });

    const data = await res.json().catch(() => ({}));
    if (res.ok && data.success) {
      return { success: true };
    }
    return { error: data.error || `Failed to update administrator status (${res.status}).` };
  } catch (err) {
    return { error: err?.message || 'Admin service is currently unreachable.' };
  }
}

/**
 * Super Admin: Permanently Delete an Administrator Account
 * Enforces safeguards against deleting self and last super admin.
 */
export async function superAdminDeleteAdmin(adminId) {
  const current = getWebsiteAdminSession() || getPortalAdminSession();
  const token = current?.token || current?.id;
  const requesterEmail = current?.email;

  if (current && (current.id === adminId || current.user_id === adminId || current.email === adminId)) {
    return { error: 'Security Safeguard: You cannot delete your own account while logged in.' };
  }

  // Server-only endpoint (admin_scopes is service_role only under locked-down RLS)
  try {
    const res = await fetch('/api/admin/users/delete', {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {})
      },
      body: JSON.stringify({ adminId, token, requesterEmail })
    });

    const data = await res.json().catch(() => ({}));
    if (res.ok && data.success) {
      return { success: true, message: data.message };
    }
    return { error: data.error || `Failed to delete administrator (${res.status}).` };
  } catch (err) {
    return { error: err?.message || 'Admin service is currently unreachable.' };
  }
}

/**
 * Resends the official assignment / invitation email
 */
export async function superAdminResendInvite(adminId) {
  const current = getWebsiteAdminSession() || getPortalAdminSession();
  const token = current?.token;

  try {
    const res = await fetch('/api/admin/users/resend-invite', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {})
      },
      body: JSON.stringify({ adminId })
    });

    const data = await res.json().catch(() => ({}));
    if (res.ok && data.success) return { success: true, message: data.message };
    if (!res.ok && data.error) return { error: data.error };
  } catch (err) {
    return { error: err.message };
  }

  return { error: 'Could not send invitation email.' };
}

// =============================================================================
// ADMIN PASSWORD RESET VIA EMAIL & OTP
// =============================================================================

export function getAdminOtpRegNumber(adminId) {
  if (!adminId) return 'ADMIN';
  const clean = String(adminId).replace(/^admin-/, '');
  return `ADM-${clean}`.slice(0, 30);
}

export async function requestAdminPasswordReset(adminEmail) {
  if (!adminEmail || !adminEmail.trim()) {
    return { success: false, error: 'Please enter your administrator email address.' };
  }

  const cleanEmail = adminEmail.trim().toLowerCase();

  // Server-only endpoint (admin_scopes is service_role only under locked-down RLS)
  try {
    const res = await fetch('/api/admin/auth/forgot-password', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: cleanEmail })
    });

    const data = await res.json().catch(() => ({}));
    if (res.ok && data.success) {
      return { success: true, maskedEmail: data.maskedEmail, expiresAt: data.expiresAt };
    }
    return {
      success: false,
      error: data.error || `Unable to request password reset (${res.status}).`,
      retryAfterSeconds: data.retryAfterSeconds
    };
  } catch (err) {
    return { success: false, error: err?.message || 'Authentication service is currently unreachable.' };
  }
}

export async function confirmAdminPasswordReset(adminEmail, otpCode, newPassword) {
  if (!adminEmail || !otpCode || !newPassword) {
    return { success: false, error: 'All fields are required.' };
  }

  if (newPassword.length < 6) {
    return { success: false, error: 'Password must be at least 6 characters long.' };
  }

  const cleanEmail = adminEmail.trim().toLowerCase();
  const cleanOtp = String(otpCode || '').replace(/\D/g, '').trim();

  if (!cleanOtp || cleanOtp.length !== 6) {
    return { success: false, error: 'Please enter a valid 6-digit verification code.' };
  }

  // Server-only endpoint (admin_scopes & otp_verifications are service_role only under locked-down RLS)
  try {
    const res = await fetch('/api/admin/auth/reset-password', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: cleanEmail, otp: cleanOtp, newPassword })
    });

    const data = await res.json().catch(() => ({}));
    if (res.ok && data.success) {
      return { success: true, message: data.message || 'Password reset successfully.' };
    }
    return { success: false, error: data?.error || `Server responded with status ${res.status}` };
  } catch (err) {
    return { success: false, error: err?.message || 'Authentication service is currently unreachable.' };
  }
}

/**
 * Request single-use 6-digit access OTP for administrator login / verification.
 */
export async function requestAdminAccessOtp(adminEmail, targetPlatform = 'website') {
  if (!adminEmail || !adminEmail.trim()) {
    return { success: false, error: 'Please enter your administrator email address.' };
  }

  const cleanEmail = adminEmail.trim().toLowerCase();

  // Server-only endpoint (admin_scopes & otp_verifications are service_role only under locked-down RLS)
  try {
    const res = await fetch('/api/admin/auth/request-otp', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: cleanEmail, targetPlatform })
    });

    const data = await res.json().catch(() => ({}));
    if (res.ok && data.success) {
      return { success: true, maskedEmail: data.maskedEmail, expiresAt: data.expiresAt };
    }
    return {
      success: false,
      error: data.error || `Unable to send access code (${res.status}).`,
      retryAfterSeconds: data.retryAfterSeconds
    };
  } catch (err) {
    return { success: false, error: err?.message || 'Authentication service is currently unreachable.' };
  }
}

/**
 * Verify 6-digit access OTP and establish 1-hour administrator session.
 */
export async function verifyAdminAccessOtp(adminEmail, otpCode, targetPlatform = 'website') {
  if (!adminEmail || !otpCode) {
    return { success: false, error: 'Email and verification code are required.' };
  }

  const cleanEmail = adminEmail.trim().toLowerCase();
  const cleanOtp = String(otpCode || '').replace(/\D/g, '').trim();

  if (!cleanOtp || cleanOtp.length !== 6) {
    return { success: false, error: 'Please enter a valid 6-digit verification code.' };
  }

  // Server-only endpoint (admin_scopes & otp_verifications are service_role only under locked-down RLS)
  try {
    const res = await fetch('/api/admin/auth/verify-otp', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: cleanEmail, otp: cleanOtp, targetPlatform })
    });

    const data = await res.json().catch(() => ({}));
    if (res.ok && data.success && data.session) {
      const storageKey = targetPlatform === 'website' ? ADMIN_SESSION_STORAGE_KEY : PORTAL_ADMIN_SESSION_KEY;
      localStorage.setItem(storageKey, JSON.stringify(data.session));
      await recordAdminAction('otp_login', 'admin_session', data.session.id, {
        email: data.session.email,
        scope: data.session.scope,
        role: data.session.role
      });
      return { success: true, session: data.session, admin: data.session };
    }
    return { success: false, error: data?.error || `Invalid or expired verification code (${res.status}).` };
  } catch (err) {
    return { success: false, error: err?.message || 'Authentication service is currently unreachable.' };
  }
}

/**
 * Super Admin: Update administrator permissions and capabilities in database.
 * Supports both signatures:
 *   1. superAdminUpdateAdminPermissions({ adminId, permissions, role, scope, assignedLevel })
 *   2. superAdminUpdateAdminPermissions(adminId, { permissions, role, scope, assignedLevel })
 */
export async function superAdminUpdateAdminPermissions(arg1, arg2 = {}) {
  let adminId;
  let permissions = [];
  let role = null;
  let scope = null;
  let assignedLevel = null;

  if (arg1 && typeof arg1 === 'object') {
    adminId = arg1.adminId || arg1.id;
    permissions = Array.isArray(arg1.permissions) ? arg1.permissions : [];
    role = arg1.role || null;
    scope = arg1.scope || null;
    assignedLevel = arg1.assignedLevel || arg1.assigned_level || null;
  } else {
    adminId = arg1;
    const opts = (arg2 && typeof arg2 === 'object') ? arg2 : {};
    permissions = Array.isArray(opts.permissions) ? opts.permissions : [];
    role = opts.role || null;
    scope = opts.scope || null;
    assignedLevel = opts.assignedLevel || opts.assigned_level || null;
  }

  if (!adminId) {
    return { success: false, error: 'Administrator ID is required.' };
  }

  const current = getWebsiteAdminSession() || getPortalAdminSession();
  const token = current?.token || current?.id;

  // Server-only endpoint (admin_scopes is service_role only under locked-down RLS)
  try {
    const res = await fetch('/api/admin/users/permissions', {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {})
      },
      body: JSON.stringify({
        token,
        requesterEmail: current?.email,
        adminId,
        permissions,
        role,
        scope,
        assignedLevel
      })
    });

    const data = await res.json().catch(() => ({}));
    if (res.ok && data.success) {
      return { success: true, message: data.message || 'Permissions updated successfully.' };
    }
    return { success: false, error: data.error || `Failed to update administrator permissions (${res.status}).` };
  } catch (err) {
    return { success: false, error: err?.message || 'Unable to reach admin service.' };
  }
}
