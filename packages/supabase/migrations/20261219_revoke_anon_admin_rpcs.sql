-- =============================================================================
-- NACOS FUTO: Harden Admin SQL RPC Permissions (Safe & Idempotent)
-- Revokes public `anon` execution privileges on sensitive write/destructive RPCs.
-- Dynamically matches exact function signatures in pg_proc so it never fails
-- with ERROR 42883 if a function is overloaded or not yet created.
-- Run in Supabase SQL Editor.
-- =============================================================================

DO $$
DECLARE
  fn_record RECORD;
BEGIN
  FOR fn_record IN
    SELECT p.oid::regprocedure AS sig, p.proname
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.proname IN (
        'upsert_student_course_result',
        'delete_election_year_cascade',
        'admin_delete_student_completely',
        'set_active_academic_session',
        'set_active_academic_semester',
        'set_global_academic_context'
      )
  LOOP
    EXECUTE format('REVOKE EXECUTE ON FUNCTION %s FROM anon, authenticated, PUBLIC;', fn_record.sig);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role;', fn_record.sig);
    RAISE NOTICE 'Hardened permissions on % (service_role only)', fn_record.sig;
  END LOOP;
END $$;
