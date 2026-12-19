-- =============================================================================
-- NACOS FUTO: Hardened Row-Level Security (RLS) Lockdown Migration
-- =============================================================================
-- IMPORTANT ROLLOUT ORDER (SO ADMIN DASHBOARDS NEVER BREAK):
--   1. Set SUPABASE_SERVICE_ROLE_KEY and SESSION_SECRET in Vercel & local .env.
--   2. Deploy the hardened api/index.js (all admin UI writes go through /api/*
--      using the server-only SUPABASE_SERVICE_ROLE_KEY).
--   3. Verify admin dashboard logins & CRUD actions work via /api/*.
--   4. Run this script in the Supabase SQL Editor.
--
-- DESIGN GOALS:
--   - Zero impact on admin UI: admins keep managing everything from their
--     existing dashboards; they never need to open Supabase.
--   - Minimal egress: public CMS tables remain read-only for anon/authenticated
--     clients (paired with @nacos/state TanStack Query caching).
--   - Strict security: removes all wide-open `USING (true)` write/PII policies
--     so the public anon key cannot read admin hashes, PII, or alter votes/fees.
-- =============================================================================

DO $$
DECLARE
  pol RECORD;
  public_read_tables TEXT[] := ARRAY[
    'academic_settings',
    'announcements',
    'events',
    'gallery_items',
    'media_assets',
    'website_hero_slides',
    'courses',
    'electra_elections',
    'electra_positions',
    'electra_candidates',
    'electra_news',
    'electra_election_results'
  ];
  private_tables TEXT[] := ARRAY[
    'admin_scopes',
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
    'payment_fees',
    'payments',
    'webhook_events',
    'electra_accreditations',
    'electra_votes',
    'payment_notifications',
    'audit_logs'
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

      EXECUTE format(
        'CREATE POLICY %I ON public.%I FOR SELECT TO anon, authenticated USING (true);',
        tbl || '_public_read', tbl
      );
      EXECUTE format(
        'CREATE POLICY %I ON public.%I FOR ALL TO service_role USING (true) WITH CHECK (true);',
        tbl || '_service_role_all', tbl
      );
      RAISE NOTICE 'Locked down public-read table: %', tbl;
    END IF;
  END LOOP;

  -- 2. Sensitive PII / Auth / Payment / Voting tables: service_role ONLY
  --    (Admin dashboards & student portals access these via authenticated /api/* endpoints.)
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
