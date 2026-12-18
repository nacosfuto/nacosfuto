-- =============================================================================
-- NACOS FUTO: Student Transcript & Onboarding Profile Fields Migration
-- Adds required student particulars to public.profiles for onboarding,
-- profile management, and academic transcript generation.
-- =============================================================================

ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS gender VARCHAR(10);
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS date_of_birth TEXT;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS nationality TEXT DEFAULT 'NIGERIAN';
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS state_of_origin TEXT;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS date_of_entry TEXT;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS mode_of_entry VARCHAR(30) DEFAULT 'UTME';
