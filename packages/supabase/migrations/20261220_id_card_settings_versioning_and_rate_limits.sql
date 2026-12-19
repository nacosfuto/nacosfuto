-- =============================================================================
-- NACOS FUTO: Optimistic Concurrency Control & Distributed Rate Limiting
-- Migration: 20261220_id_card_settings_versioning_and_rate_limits.sql
-- =============================================================================
-- SAFE & BACKWARD-COMPATIBLE:
--   - Does NOT drop, truncate, or modify existing rows.
--   - Adds an optional `version` column to `id_card_settings` for optimistic
--     concurrency control (prevents silent lost updates on concurrent edits).
--   - Adds `api_rate_limits` + atomic RPC for distributed serverless rate
--     limiting (service_role only).
-- =============================================================================

-- 1. Optimistic Concurrency Control on `id_card_settings`
ALTER TABLE IF EXISTS public.id_card_settings
  ADD COLUMN IF NOT EXISTS version INTEGER NOT NULL DEFAULT 1;

CREATE OR REPLACE FUNCTION public.bump_id_card_settings_version()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.version := COALESCE(OLD.version, 0) + 1;
  NEW.updated_at := NOW();
  RETURN NEW;
END;
$$;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_tables WHERE schemaname = 'public' AND tablename = 'id_card_settings') THEN
    DROP TRIGGER IF EXISTS trg_bump_id_card_settings_version ON public.id_card_settings;
    CREATE TRIGGER trg_bump_id_card_settings_version
      BEFORE UPDATE ON public.id_card_settings
      FOR EACH ROW
      EXECUTE FUNCTION public.bump_id_card_settings_version();
  END IF;
END $$;

-- Atomic compare-and-swap writer for `id_card_settings` JSON stores (service_role only).
-- Returns: { ok: true, version: N } on success, or { ok: false, conflict: true, current_version: M }
CREATE OR REPLACE FUNCTION public.upsert_store_with_version(
  p_id TEXT,
  p_academic_session TEXT,
  p_expected_version INTEGER DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_row public.id_card_settings%ROWTYPE;
BEGIN
  IF p_id IS NULL OR length(trim(p_id)) = 0 THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Store id is required.');
  END IF;

  -- Lock the target row if it exists to serialize concurrent updates
  SELECT id, academic_session, updated_at, version
    INTO v_row
    FROM public.id_card_settings
   WHERE id = p_id
   FOR UPDATE;

  IF NOT FOUND THEN
    INSERT INTO public.id_card_settings (id, academic_session, updated_at, version)
    VALUES (p_id, p_academic_session, NOW(), 1)
    RETURNING id, academic_session, updated_at, version INTO v_row;

    RETURN jsonb_build_object('ok', true, 'version', v_row.version, 'updated_at', v_row.updated_at);
  END IF;

  IF p_expected_version IS NOT NULL AND COALESCE(v_row.version, 1) <> p_expected_version THEN
    RETURN jsonb_build_object(
      'ok', false,
      'conflict', true,
      'current_version', COALESCE(v_row.version, 1),
      'updated_at', v_row.updated_at,
      'error', 'Concurrent modification detected. Reload the latest data and retry.'
    );
  END IF;

  UPDATE public.id_card_settings
     SET academic_session = p_academic_session
   WHERE id = p_id
  RETURNING id, academic_session, updated_at, version INTO v_row;

  RETURN jsonb_build_object('ok', true, 'version', v_row.version, 'updated_at', v_row.updated_at);
END;
$$;

REVOKE ALL ON FUNCTION public.upsert_store_with_version(TEXT, TEXT, INTEGER) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.upsert_store_with_version(TEXT, TEXT, INTEGER) TO service_role;

-- 2. Distributed Sliding-Window Rate Limiting Table (service_role only)
CREATE TABLE IF NOT EXISTS public.api_rate_limits (
  key TEXT PRIMARY KEY,
  window_start TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  request_count INTEGER NOT NULL DEFAULT 1,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.api_rate_limits ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS api_rate_limits_service_role_only ON public.api_rate_limits;
CREATE POLICY api_rate_limits_service_role_only
  ON public.api_rate_limits
  FOR ALL TO service_role
  USING (true) WITH CHECK (true);

CREATE OR REPLACE FUNCTION public.check_and_increment_rate_limit(
  p_key TEXT,
  p_window_seconds INTEGER DEFAULT 900,
  p_max_requests INTEGER DEFAULT 10
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_now TIMESTAMPTZ := NOW();
  v_row public.api_rate_limits%ROWTYPE;
  v_elapsed_sec NUMERIC;
  v_retry_after INTEGER;
BEGIN
  IF p_key IS NULL OR length(trim(p_key)) = 0 THEN
    RETURN jsonb_build_object('allowed', true, 'retry_after_seconds', 0);
  END IF;

  SELECT key, window_start, request_count, updated_at
    INTO v_row
    FROM public.api_rate_limits
   WHERE key = p_key
   FOR UPDATE;

  IF NOT FOUND THEN
    INSERT INTO public.api_rate_limits (key, window_start, request_count, updated_at)
    VALUES (p_key, v_now, 1, v_now);
    RETURN jsonb_build_object('allowed', true, 'remaining', GREATEST(p_max_requests - 1, 0), 'retry_after_seconds', 0);
  END IF;

  v_elapsed_sec := EXTRACT(EPOCH FROM (v_now - v_row.window_start));
  IF v_elapsed_sec >= p_window_seconds THEN
    UPDATE public.api_rate_limits
       SET window_start = v_now, request_count = 1, updated_at = v_now
     WHERE key = p_key;
    RETURN jsonb_build_object('allowed', true, 'remaining', GREATEST(p_max_requests - 1, 0), 'retry_after_seconds', 0);
  END IF;

  IF v_row.request_count >= p_max_requests THEN
    v_retry_after := GREATEST(CEIL(p_window_seconds - v_elapsed_sec)::INTEGER, 1);
    RETURN jsonb_build_object('allowed', false, 'remaining', 0, 'retry_after_seconds', v_retry_after);
  END IF;

  UPDATE public.api_rate_limits
     SET request_count = request_count + 1, updated_at = v_now
   WHERE key = p_key;

  RETURN jsonb_build_object(
    'allowed', true,
    'remaining', GREATEST(p_max_requests - (v_row.request_count + 1), 0),
    'retry_after_seconds', 0
  );
END;
$$;

REVOKE ALL ON FUNCTION public.check_and_increment_rate_limit(TEXT, INTEGER, INTEGER) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.check_and_increment_rate_limit(TEXT, INTEGER, INTEGER) TO service_role;
