-- =============================================================================
-- NACOS FUTO: NDPA 2023 Privacy Data Requests Persistence Table
-- Migration: 20261220_privacy_data_requests.sql
-- =============================================================================
-- SAFE & BACKWARD-COMPATIBLE:
--   - Stores student data-subject requests (access, correction, deletion, export)
--     with audit timestamps and email dispatch tracking.
--   - Locked down to service_role only via RLS.
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.privacy_data_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NULL,
  registration_number TEXT NULL,
  request_type TEXT NOT NULL CHECK (request_type IN ('access', 'correction', 'deletion', 'export')),
  details TEXT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'in_review', 'completed', 'rejected')),
  email_dispatched BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_privacy_data_requests_student
  ON public.privacy_data_requests (student_id, registration_number, created_at DESC);

ALTER TABLE public.privacy_data_requests ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS privacy_data_requests_service_role_only ON public.privacy_data_requests;
CREATE POLICY privacy_data_requests_service_role_only
  ON public.privacy_data_requests
  FOR ALL TO service_role
  USING (true) WITH CHECK (true);
