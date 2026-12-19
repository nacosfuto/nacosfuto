/**
 * @file packages/auth/src/portalAuth.js
 * Production-ready Student Portal Administrator Authentication Module
 * 
 * Sourced directly from Supabase database `admin_scopes` table and serverless auth endpoints.
 * Zero hardcoded mock users or mock storage.
 * Enforces strict 60-minute session limits and database verification.
 */

import {
  loginPortalAdmin,
  logoutPortalAdmin,
  getPortalAdminSession,
  verifyLiveAdminSession,
  superAdminGetAdmins,
  superAdminCreateAdmin,
  superAdminToggleAdmin,
  superAdminDeleteAdmin,
  superAdminResendInvite,
  requestAdminPasswordReset,
  confirmAdminPasswordReset,
  superAdminUpdateAdminPermissions,
  AVAILABLE_ADMIN_FEATURES
} from '@nacos/supabase/adminAuth';

const STUDENT_USER_SESSION_KEY = 'nacos_user';

export {
  loginPortalAdmin,
  logoutPortalAdmin,
  getPortalAdminSession,
  verifyLiveAdminSession,
  superAdminResendInvite,
  requestAdminPasswordReset,
  confirmAdminPasswordReset,
  superAdminUpdateAdminPermissions,
  AVAILABLE_ADMIN_FEATURES
};

export function getStudentSession() {
  if (typeof window === 'undefined') return null;
  const stored = localStorage.getItem(STUDENT_USER_SESSION_KEY);
  if (!stored) return null;
  try {
    return JSON.parse(stored);
  } catch (e) {
    return null;
  }
}

/**
 * Fetch portal administrators via authenticated server API (never direct browser queries to locked-down admin_scopes)
 */
export async function fetchPortalAdminsFromSupabase() {
  try {
    const result = await superAdminGetAdmins();
    const allAdmins = Array.isArray(result?.admins) ? result.admins : [];
    const portalScopes = new Set(['student_portal', 'super_admin']);
    const portalRoles = new Set(['portal_admin', 'course_adviser', 'super_admin']);
    return allAdmins
      .filter(a => portalScopes.has(String(a?.scope || '').toLowerCase()) || portalRoles.has(String(a?.role || '').toLowerCase()))
      .map(a => ({ ...a, name: a.full_name || a.name }));
  } catch (err) {
    console.warn('fetchPortalAdminsFromSupabase notice:', err);
    return [];
  }
}

/**
 * Super Admin: Update assigned academic level for a portal administrator via authenticated server API
 * @param {string} adminId
 * @param {string} level 'all' | '100' | '200' | '300' | '400' | '500'
 */
export async function updateAdminAssignedLevel(adminId, level) {
  const cleanLevel = String(level || 'all').toLowerCase().replace(' level', '');

  const result = await superAdminUpdateAdminPermissions(adminId, { assignedLevel: cleanLevel });
  if (!result || result.success === false) {
    return { error: result?.error || 'Failed to update administrator assigned level.' };
  }

  const liveAdmins = await fetchPortalAdminsFromSupabase();

  if (typeof window !== 'undefined') {
    const current = getPortalAdminSession();
    if (current && (current.id === adminId || current.user_id === adminId)) {
      const { token: _removed, ...safeMeta } = current;
      safeMeta.assigned_level = cleanLevel;
      localStorage.setItem('nacos_portal_admin_session', JSON.stringify(safeMeta));
    }
  }

  return { success: true, admins: liveAdmins };
}

/**
 * Create a new Portal Administrator / Course Adviser and sync live to Supabase
 */
export async function createPortalAdmin({ email, fullName, role = 'portal_admin', permissions = ['feature:student_registry', 'feature:results_management'], assignedLevel = 'all', initialPassword = '', password = '' }) {
  const isSuper = role === 'super_admin';
  const isElectoral = role === 'electoral_admin' || role === 'electra_admin';
  const cleanScope = isSuper ? 'super_admin' : (isElectoral ? 'electoral_admin' : 'student_portal');
  const cleanPerms = isSuper ? ['*'] : (isElectoral ? ['feature:election_management'] : permissions);

  const result = await superAdminCreateAdmin({
    email,
    fullName,
    role: role || 'portal_admin',
    scope: cleanScope,
    assigned_level: assignedLevel,
    permissions: cleanPerms,
    initialPassword: initialPassword || password || '',
    password: password || initialPassword || ''
  });

  if (result.error) {
    return { error: result.error };
  }

  const liveAdmins = await fetchPortalAdminsFromSupabase();
  return { success: true, admin: result.admin, admins: liveAdmins };
}

/**
 * Toggle portal administrator active/suspended status
 */
export async function togglePortalAdminStatus(adminId, isActive) {
  const result = await superAdminToggleAdmin(adminId, isActive);
  if (result.error) {
    return { error: result.error };
  }
  const liveAdmins = await fetchPortalAdminsFromSupabase();
  return { success: true, admins: liveAdmins };
}

/**
 * Permanently delete a portal administrator from the database
 */
export async function deletePortalAdmin(adminId) {
  const result = await superAdminDeleteAdmin(adminId);
  if (result.error) {
    return { error: result.error };
  }
  const liveAdmins = await fetchPortalAdminsFromSupabase();
  return { success: true, admins: liveAdmins };
}
