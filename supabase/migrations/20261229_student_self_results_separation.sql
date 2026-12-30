-- =============================================================================
-- NACOS FUTO: Separate Student Self-Entered Results from Official Admin Results
-- =============================================================================
-- Architecture:
--   1. public.student_results       = Official departmental results (Admin write-only).
--   2. public.student_self_results  = Student self-entered grades (written only via
--                                     server-validated POST /api/student/results/save).
--   3. Both tables stay locked to service_role via RLS so no browser client can
--      ever tamper with official records or another student's data.
--   4. Official records always override self-entered records per
--      (registration_number, course_code, academic_session, semester).
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.student_self_results (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  student_id TEXT,
  user_id UUID,
  registration_number VARCHAR(50) NOT NULL,
  matric_number VARCHAR(50),
  student_name TEXT,
  course_id UUID,
  course_code VARCHAR(20) NOT NULL,
  course_title TEXT,
  credit_units INTEGER NOT NULL DEFAULT 3 CHECK (credit_units BETWEEN 1 AND 12),
  level INTEGER NOT NULL DEFAULT 100 CHECK (level IN (100, 200, 300, 400, 500)),
  semester VARCHAR(30) NOT NULL DEFAULT 'First Semester',
  academic_session VARCHAR(50) NOT NULL DEFAULT '2026/2027',
  entry_mode VARCHAR(20) NOT NULL DEFAULT 'score' CHECK (entry_mode IN ('score', 'grade')),
  score NUMERIC(5,2) CHECK (score IS NULL OR (score >= 0 AND score <= 100)),
  grade VARCHAR(5) NOT NULL CHECK (grade IN ('A', 'B', 'C', 'D', 'E', 'F')),
  grade_point NUMERIC(3,2) NOT NULL CHECK (grade_point >= 0 AND grade_point <= 5),
  quality_points NUMERIC(5,2) NOT NULL CHECK (quality_points >= 0),
  status VARCHAR(20) DEFAULT 'Passed',
  grading_scale_version VARCHAR(20) DEFAULT '5.0',
  created_at TIMESTAMPTZ DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL
);

-- Prevent duplicate self-entered rows for the same student/course/session/semester
CREATE UNIQUE INDEX IF NOT EXISTS uq_student_self_results_entry
  ON public.student_self_results (LOWER(registration_number), UPPER(course_code), academic_session, semester);

-- Fast lookups for student portal reads and official-override merges
CREATE INDEX IF NOT EXISTS idx_student_self_results_reg
  ON public.student_self_results (LOWER(registration_number));

CREATE INDEX IF NOT EXISTS idx_student_self_results_student_id
  ON public.student_self_results (student_id);

CREATE INDEX IF NOT EXISTS idx_student_self_results_scope
  ON public.student_self_results (LOWER(registration_number), academic_session, semester);

-- Strict RLS: service_role only (accessed exclusively through authenticated /api/student/results)
ALTER TABLE public.student_self_results ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow public read student_self_results" ON public.student_self_results;
DROP POLICY IF EXISTS "Allow modify student_self_results" ON public.student_self_results;
DROP POLICY IF EXISTS "service_role_all_student_self_results" ON public.student_self_results;

CREATE POLICY "service_role_all_student_self_results"
  ON public.student_self_results
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

REVOKE ALL ON public.student_self_results FROM anon, authenticated;
GRANT ALL ON public.student_self_results TO service_role;
