-- =============================================================================
-- NACOS FUTO: ADR-002 Wave 2 Normalized Schema Foundation
-- Migration: 20261220_normalize_upskill_and_notifications.sql
-- =============================================================================
-- SAFE & ADDITIVE ONLY:
--   - Does NOT drop or modify `id_card_settings` or existing JSON store rows.
--   - Establishes normalized, indexed, FK-enforced tables for high-growth
--     domains currently stored as JSON blobs inside `id_card_settings`:
--       * admin_notifications (replaces store_admin_notifications)
--       * upskill_courses (replaces store_upskill_courses)
--       * upskill_topics (replaces store_upskill_topics)
--       * upskill_enrollments (replaces store_upskill_enrollments)
--       * upskill_creator_applications (replaces store_upskill_creator_applications)
--   - Enforces strict RLS: public catalog read where appropriate, service_role
--     only for PII/enrollments/applications/notifications.
-- =============================================================================

-- 1. Admin Notifications (service_role only)
CREATE TABLE IF NOT EXISTS public.admin_notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  scope TEXT NOT NULL DEFAULT 'all',
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  severity TEXT NOT NULL DEFAULT 'info' CHECK (severity IN ('info', 'success', 'warning', 'error')),
  is_read BOOLEAN NOT NULL DEFAULT false,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_admin_notifications_scope_created
  ON public.admin_notifications (scope, created_at DESC);

ALTER TABLE public.admin_notifications ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS admin_notifications_service_role_only ON public.admin_notifications;
CREATE POLICY admin_notifications_service_role_only
  ON public.admin_notifications FOR ALL TO service_role USING (true) WITH CHECK (true);

-- 2. Upskill Courses (public read for published courses, service_role write)
CREATE TABLE IF NOT EXISTS public.upskill_courses (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  slug TEXT UNIQUE,
  description TEXT,
  level TEXT NOT NULL DEFAULT 'beginner',
  category TEXT,
  thumbnail_url TEXT,
  instructor_name TEXT,
  instructor_id TEXT,
  tags TEXT[] NOT NULL DEFAULT '{}'::text[],
  is_published BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_upskill_courses_published
  ON public.upskill_courses (is_published, created_at DESC);

ALTER TABLE public.upskill_courses ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS upskill_courses_public_read ON public.upskill_courses;
CREATE POLICY upskill_courses_public_read
  ON public.upskill_courses FOR SELECT TO anon, authenticated USING (is_published = true);
DROP POLICY IF EXISTS upskill_courses_service_role_all ON public.upskill_courses;
CREATE POLICY upskill_courses_service_role_all
  ON public.upskill_courses FOR ALL TO service_role USING (true) WITH CHECK (true);

-- 3. Upskill Course Topics / Lessons (FK -> upskill_courses)
CREATE TABLE IF NOT EXISTS public.upskill_topics (
  id TEXT PRIMARY KEY,
  course_id TEXT NOT NULL REFERENCES public.upskill_courses(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  summary_text TEXT,
  video_url TEXT,
  duration TEXT,
  start_playing_at INTEGER NOT NULL DEFAULT 0,
  order_index INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_upskill_topics_course_order
  ON public.upskill_topics (course_id, order_index ASC);

ALTER TABLE public.upskill_topics ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS upskill_topics_public_read ON public.upskill_topics;
CREATE POLICY upskill_topics_public_read
  ON public.upskill_topics FOR SELECT TO anon, authenticated
  USING (EXISTS (SELECT 1 FROM public.upskill_courses c WHERE c.id = course_id AND c.is_published = true));
DROP POLICY IF EXISTS upskill_topics_service_role_all ON public.upskill_topics;
CREATE POLICY upskill_topics_service_role_all
  ON public.upskill_topics FOR ALL TO service_role USING (true) WITH CHECK (true);

-- 4. Upskill Enrollments (PII — service_role only)
CREATE TABLE IF NOT EXISTS public.upskill_enrollments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  course_id TEXT NOT NULL REFERENCES public.upskill_courses(id) ON DELETE CASCADE,
  student_id UUID NULL,
  registration_number TEXT NULL,
  email TEXT NULL,
  progress JSONB NOT NULL DEFAULT '{}'::jsonb,
  completed_at TIMESTAMPTZ NULL,
  enrolled_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (course_id, registration_number)
);

CREATE INDEX IF NOT EXISTS idx_upskill_enrollments_course
  ON public.upskill_enrollments (course_id, enrolled_at DESC);

ALTER TABLE public.upskill_enrollments ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS upskill_enrollments_service_role_only ON public.upskill_enrollments;
CREATE POLICY upskill_enrollments_service_role_only
  ON public.upskill_enrollments FOR ALL TO service_role USING (true) WITH CHECK (true);

-- 5. Upskill Creator Applications (PII — service_role only)
CREATE TABLE IF NOT EXISTS public.upskill_creator_applications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name TEXT NOT NULL,
  email TEXT NOT NULL,
  registration_number TEXT NULL,
  proposed_topic TEXT NOT NULL,
  portfolio_url TEXT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  review_notes TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_upskill_creator_apps_status
  ON public.upskill_creator_applications (status, created_at DESC);

ALTER TABLE public.upskill_creator_applications ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS upskill_creator_apps_service_role_only ON public.upskill_creator_applications;
CREATE POLICY upskill_creator_apps_service_role_only
  ON public.upskill_creator_applications FOR ALL TO service_role USING (true) WITH CHECK (true);
