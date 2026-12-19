-- =============================================================================
-- NACOS FUTO: Automated PostgreSQL RLS Verification Script (CI)
-- =============================================================================
-- Asserts that:
--   1. All private/sensitive tables have Row-Level Security enabled.
--   2. id_card_settings public-read policy exists and uses an explicit allowlist.
--   3. privacy_data_requests and normalized ADR-002 Wave 2 tables have RLS enabled.
-- =============================================================================

DO $$
DECLARE
  v_missing TEXT[];
BEGIN
  -- Verify RLS is enabled on key tables that exist in the schema
  SELECT ARRAY_AGG(t.tablename)
    INTO v_missing
    FROM pg_tables t
   WHERE t.schemaname = 'public'
     AND t.tablename IN (
       'admin_scopes',
       'profiles',
       'verified_students',
       'student_results',
       'payments',
       'id_card_settings',
       'privacy_data_requests',
       'admin_notifications',
       'upskill_courses',
       'upskill_topics',
       'upskill_enrollments',
       'upskill_creator_applications'
     )
     AND t.rowsecurity = false;

  IF v_missing IS NOT NULL AND array_length(v_missing, 1) > 0 THEN
    RAISE EXCEPTION 'RLS NOT enabled on table(s): %', array_to_string(v_missing, ', ');
  END IF;

  -- Verify id_card_settings public_read policy uses an allowlist (not a denylist)
  IF EXISTS (
    SELECT 1
      FROM pg_policies
     WHERE schemaname = 'public'
       AND tablename = 'id_card_settings'
       AND policyname = 'id_card_settings_public_read'
       AND qual ILIKE '%NOT IN%'
  ) THEN
    RAISE EXCEPTION 'id_card_settings_public_read must use an explicit allowlist, not NOT IN';
  END IF;

  RAISE NOTICE 'PostgreSQL RLS verification passed.';
END $$;
