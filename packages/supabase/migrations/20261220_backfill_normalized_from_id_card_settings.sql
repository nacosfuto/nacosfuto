-- =============================================================================
-- NACOS FUTO: ADR-002 Wave 2 Idempotent Backfill Migration
-- Migration: 20261220_backfill_normalized_from_id_card_settings.sql
-- =============================================================================
-- SAFE & IDEMPOTENT (Run AFTER 20261220_normalize_upskill_and_notifications.sql):
--   - Copies existing JSON array rows from `public.id_card_settings` into the
--     normalized tables without deleting or modifying `id_card_settings`.
--   - Skips malformed JSON or orphaned rows cleanly.
--   - Uses ON CONFLICT DO NOTHING so re-running is always safe.
-- =============================================================================

-- 1. Backfill upskill_courses from store_upskill_courses
DO $$
DECLARE
  v_raw TEXT;
BEGIN
  SELECT academic_session INTO v_raw FROM public.id_card_settings WHERE id = 'store_upskill_courses';
  IF v_raw IS NOT NULL AND v_raw LIKE '[%' THEN
    INSERT INTO public.upskill_courses (
      id, title, slug, description, level, category, thumbnail_url,
      instructor_name, instructor_id, tags, is_published, updated_at
    )
    SELECT
      elem->>'id',
      COALESCE(elem->>'title', 'Untitled Course'),
      NULLIF(elem->>'slug', ''),
      elem->>'description',
      COALESCE(elem->>'level', 'beginner'),
      elem->>'category',
      COALESCE(elem->>'thumbnail_url', elem->>'thumbnail'),
      COALESCE(elem->>'instructor_name', elem->>'instructor'),
      elem->>'instructor_id',
      CASE
        WHEN jsonb_typeof(elem->'tags') = 'array'
        THEN ARRAY(SELECT jsonb_array_elements_text(elem->'tags'))
        ELSE '{}'::text[]
      END,
      COALESCE((elem->>'is_published')::boolean, (elem->>'published')::boolean, false),
      NOW()
    FROM jsonb_array_elements(v_raw::jsonb) AS elem
    WHERE elem->>'id' IS NOT NULL AND elem->>'title' IS NOT NULL
    ON CONFLICT (id) DO NOTHING;
  END IF;
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'Skipping store_upskill_courses backfill: %', SQLERRM;
END $$;

-- 2. Backfill upskill_topics from store_upskill_topics (only valid parent course_id)
DO $$
DECLARE
  v_raw TEXT;
BEGIN
  SELECT academic_session INTO v_raw FROM public.id_card_settings WHERE id = 'store_upskill_topics';
  IF v_raw IS NOT NULL AND v_raw LIKE '[%' THEN
    INSERT INTO public.upskill_topics (
      id, course_id, title, summary_text, video_url, duration,
      start_playing_at, order_index, updated_at
    )
    SELECT
      elem->>'id',
      elem->>'course_id',
      COALESCE(elem->>'title', 'Untitled Lesson'),
      COALESCE(elem->>'summary_text', elem->>'summary'),
      elem->>'video_url',
      elem->>'duration',
      COALESCE((elem->>'start_playing_at')::integer, 0),
      COALESCE((elem->>'order_index')::integer, 0),
      NOW()
    FROM jsonb_array_elements(v_raw::jsonb) AS elem
    WHERE elem->>'id' IS NOT NULL
      AND elem->>'course_id' IS NOT NULL
      AND EXISTS (SELECT 1 FROM public.upskill_courses c WHERE c.id = elem->>'course_id')
    ON CONFLICT (id) DO NOTHING;
  END IF;
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'Skipping store_upskill_topics backfill: %', SQLERRM;
END $$;

-- 3. Backfill upskill_enrollments from store_upskill_enrollments
DO $$
DECLARE
  v_raw TEXT;
BEGIN
  SELECT academic_session INTO v_raw FROM public.id_card_settings WHERE id = 'store_upskill_enrollments';
  IF v_raw IS NOT NULL AND v_raw LIKE '[%' THEN
    INSERT INTO public.upskill_enrollments (
      course_id, registration_number, email, progress, updated_at
    )
    SELECT
      elem->>'course_id',
      UPPER(NULLIF(TRIM(elem->>'registration_number'), '')),
      LOWER(NULLIF(TRIM(elem->>'email'), '')),
      CASE WHEN jsonb_typeof(elem->'progress') = 'object' THEN elem->'progress' ELSE '{}'::jsonb END,
      NOW()
    FROM jsonb_array_elements(v_raw::jsonb) AS elem
    WHERE elem->>'course_id' IS NOT NULL
      AND EXISTS (SELECT 1 FROM public.upskill_courses c WHERE c.id = elem->>'course_id')
    ON CONFLICT (course_id, registration_number) DO NOTHING;
  END IF;
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'Skipping store_upskill_enrollments backfill: %', SQLERRM;
END $$;

-- 4. Backfill admin_notifications from store_admin_notifications (if empty)
DO $$
DECLARE
  v_raw TEXT;
  v_count INTEGER;
BEGIN
  SELECT COUNT(*) INTO v_count FROM public.admin_notifications;
  IF v_count > 0 THEN
    RAISE NOTICE 'admin_notifications already has % row(s); skipping backfill.', v_count;
    RETURN;
  END IF;

  SELECT academic_session INTO v_raw FROM public.id_card_settings WHERE id = 'store_admin_notifications';
  IF v_raw IS NOT NULL AND v_raw LIKE '[%' THEN
    INSERT INTO public.admin_notifications (
      scope, title, message, severity, is_read, metadata, created_at, updated_at
    )
    SELECT
      COALESCE(elem->>'type', 'all'),
      COALESCE(elem->>'title', 'Notification'),
      COALESCE(elem->>'message', ''),
      'info',
      COALESCE((elem->>'isRead')::boolean, false),
      jsonb_build_object(
        'legacyId', elem->>'id',
        'entityId', elem->>'entityId',
        'link', elem->>'link'
      ),
      COALESCE((elem->>'createdAt')::timestamptz, NOW()),
      NOW()
    FROM jsonb_array_elements(v_raw::jsonb) AS elem
    WHERE elem->>'title' IS NOT NULL;
  END IF;
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'Skipping store_admin_notifications backfill: %', SQLERRM;
END $$;
