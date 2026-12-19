/**
 * @file packages/supabase/src/idCardStorage.js
 * ADR-003 Vertical Slice: Storage keys and local ID settings helpers extracted
 * from packages/supabase/src/idCard.js.
 */

import {
  getActiveAcademicSession,
  getActiveAcademicSemester
} from '@nacos/config/academic';

export const PAYMENTS_STORAGE_KEY = 'nacos_payments_db';
export const ID_APPLICATIONS_STORAGE_KEY = 'nacos_id_applications_db';
export const ID_SETTINGS_STORAGE_KEY = 'nacos_id_settings_db';
export const AUDIT_LOGS_STORAGE_KEY = 'nacos_admin_audit_logs_db';

/**
 * Retrieve the currently active dynamic academic session label.
 */
export function getDynamicAcademicSession() {
  return getActiveAcademicSession();
}

/**
 * Seed and retrieve local cached ID Card settings.
 */
export function getLocalIdSettingsDatabase() {
  const stored = localStorage.getItem(ID_SETTINGS_STORAGE_KEY);
  if (stored) {
    try {
      return JSON.parse(stored);
    } catch (e) {
      console.error(e);
    }
  }

  const initialSettings = {
    id: 'default',
    id_card_fee: null,
    is_application_open: true,
    academic_session: getDynamicAcademicSession(),
    academic_semester: getActiveAcademicSemester(),
    allow_reapplication_on_revoke: true,
    card_template_version: '2026.1',
    updated_at: new Date().toISOString()
  };

  localStorage.setItem(ID_SETTINGS_STORAGE_KEY, JSON.stringify(initialSettings));
  return initialSettings;
}
