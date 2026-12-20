-- =============================================================================
-- NACOS FUTO: Hardened Row-Level Security (RLS) Lockdown Migration (All 38 Tables)
-- =============================================================================
-- IMPORTANT ROLLOUT ORDER (SO ADMIN DASHBOARDS NEVER BREAK):
--   1. Set SUPABASE_SERVICE_ROLE_KEY and SESSION_SECRET in Vercel & local .env.
--   2. Deploy the latest api/index.js (includes scope-checked POST /api/admin/db
--      and transparent browser write proxy in packages/supabase/src/adminDbClient.js).
--   3. Verify admin dashboard logins & edits succeed from their existing UI.
--   4. Run this script in the Supabase SQL Editor.
--
-- DESIGN GOALS:
--   - Zero impact on admin UI: admins keep managing everything from their
--     existing dashboards; they never need to open Supabase.
--   - Minimal egress: public CMS tables remain read-only for anon/authenticated
--     clients (paired with @nacos/state TanStack Query caching).
--   - Strict security: removes all wide-open `USING (true)` write/PII policies.
-- =============================================================================

DO $$
DECLARE
  pol RECORD;
  public_read_tables TEXT[] := ARRAY[
    'academic_settings',
    'announcements',
    'department_administration',
    'events',
    'website_events',
    'gallery_items',
    'website_gallery',
    'media_assets',
    'website_hero_slides',
    'website_homepage_content',
    'website_articles',
    'academic_sessions',
    'news_articles',
    'nacos_executives',
    'nacos_executives_settings',
    'yellow_pages',
    'resource_categories',
    'resource_tags',
    'resource_tag_links',
    'resources',
    'courses',
    -- NOTE: id_card_settings writes are restricted to service_role; sensitive store_* blobs
    -- (e.g. electra accreditations/votes, verified roster) should be migrated to dedicated private tables.
    'id_card_settings',
    'electra_elections',
    'electra_positions',
    'electra_candidates',
    'electra_news',
    'electra_election_results'
  ];
  private_tables TEXT[] := ARRAY[
    'admin_scopes',
    'admin_audit_logs',
    'audit_logs',
    'student_auth',
    'student_verification_codes',
    'otp_challenges',
    'portal_admins',
    'verified_students',
    'profiles',
    'otp_verifications',
    'verification_sessions',
    'otp_rate_limits',
    'account_recovery_requests',
    'id_card_applications',
    'results',
    'student_results',
    'departmental_dues',
    'dues_payments',
    'resource_downloads',
    'resource_views',
    'payment_fees',
    'payments',
    'webhook_events',
    'payment_notifications',
    'electra_accreditations',
    'electra_votes'
  ];
  tbl TEXT;
BEGIN
  -- 1. Public-read CMS / Catalog tables: SELECT for public, ALL writes for service_role only
  FOREACH tbl IN ARRAY public_read_tables LOOP
    IF EXISTS (SELECT 1 FROM pg_tables WHERE schemaname = 'public' AND tablename = tbl) THEN
      EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', tbl);

      FOR pol IN
        SELECT policyname FROM pg_policies WHERE schemaname = 'public' AND tablename = tbl
      LOOP
        EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I;', pol.policyname, tbl);
      END LOOP;

      IF tbl = 'id_card_settings' THEN
        -- SEC-04: Explicit allowlist of public CMS/catalog keys (never a denylist).
        -- All other keys (roster, electra, upskill enrollments/applications, notifications, etc.)
        -- are strictly restricted to service_role.
        EXECUTE format(
          'CREATE POLICY %I ON public.%I FOR SELECT TO anon, authenticated USING (id IN (''default'', ''global'', ''store_academic_session_config'', ''store_homepage_content'', ''store_homepage_cms'', ''store_hero_slides'', ''store_events'', ''store_yellow_pages'', ''store_campus_clubs'', ''store_administration'', ''store_course_folders'', ''store_nacos_executives'', ''store_executives'', ''store_executives_settings'', ''store_gallery'', ''store_news'', ''store_notices'', ''store_portal_notices'', ''store_spiritual_life'', ''store_alumni'', ''store_election_settings'', ''store_electra_all_elections'', ''store_electra_contestants'', ''store_electra_election'', ''store_electra_news'', ''store_electra_posts'', ''store_upskill_courses'', ''store_upskill_topics'', ''store_upskill_workshops'', ''store_upskill_approved_creators'', ''store_upskill_verified_creators''));',
          tbl || '_public_read', tbl
        );
      ELSE
        EXECUTE format(
          'CREATE POLICY %I ON public.%I FOR SELECT TO anon, authenticated USING (true);',
          tbl || '_public_read', tbl
        );
      END IF;
      EXECUTE format(
        'CREATE POLICY %I ON public.%I FOR ALL TO service_role USING (true) WITH CHECK (true);',
        tbl || '_service_role_all', tbl
      );
      RAISE NOTICE 'Locked down public-read table: %', tbl;
    END IF;
  END LOOP;

  -- 2. Sensitive PII / Auth / Payment / Voting tables: service_role ONLY
  FOREACH tbl IN ARRAY private_tables LOOP
    IF EXISTS (SELECT 1 FROM pg_tables WHERE schemaname = 'public' AND tablename = tbl) THEN
      EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', tbl);

      FOR pol IN
        SELECT policyname FROM pg_policies WHERE schemaname = 'public' AND tablename = tbl
      LOOP
        EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I;', pol.policyname, tbl);
      END LOOP;

      EXECUTE format(
        'CREATE POLICY %I ON public.%I FOR ALL TO service_role USING (true) WITH CHECK (true);',
        tbl || '_service_role_only', tbl
      );
      RAISE NOTICE 'Locked down private table (service_role only): %', tbl;
    END IF;
  END LOOP;
END $$;
