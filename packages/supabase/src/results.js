/**
 * @file results.js
 * Official Results and Academic Grading Engine for NACOS FUTO Portal.
 * Handles student semester grades, batch CSV score uploads, and CGPA computations.
 */

import { supabase } from './client.js';
import {
  scoreToGrade,
  letterGradeToPoint,
  calculateQualityPoints,
  calculateSemesterGPA,
  calculateCumulativeCGPA,
  getDegreeClass,
  validateScore,
  validateGrade,
  DEFAULT_SCORE_BOUNDARIES,
  GRADE_POINTS_MAP,
  SUPPORTED_LETTER_GRADES,
  DEGREE_CLASSIFICATIONS,
  GRADING_SCALE_VERSION
} from '@nacos/config/grading';

export {
  scoreToGrade,
  letterGradeToPoint,
  calculateQualityPoints,
  calculateSemesterGPA,
  calculateCumulativeCGPA,
  getDegreeClass,
  validateScore,
  validateGrade,
  DEFAULT_SCORE_BOUNDARIES,
  GRADE_POINTS_MAP,
  SUPPORTED_LETTER_GRADES,
  DEGREE_CLASSIFICATIONS,
  GRADING_SCALE_VERSION
};

const STORAGE_KEY_RESULTS = 'nacos_results_db';
const STORAGE_KEY_STUDENT_RESULTS = 'nacos_student_maintained_results_db';

/**
 * FUTO Standard Grading Scale:
 * 70 - 100: A (5.0 GP)
 * 60 - 69:  B (4.0 GP)
 * 50 - 59:  C (3.0 GP)
 * 45 - 49:  D (2.0 GP)
 * 40 - 44:  E (1.0 GP)
 * 0  - 39:  F (0.0 GP - Fail / Carry Over)
 */
export function calculateFutoGrade(testScore = 0, examScore = 0, units = 3) {
  const test = Math.min(40, Math.max(0, Number(testScore) || 0));
  const exam = Math.min(60, Math.max(0, Number(examScore) || 0));
  const score = Math.round(test + exam);

  let grade = 'F';
  let point = 0.0;
  let status = 'Carry Over';

  if (score >= 70) {
    grade = 'A';
    point = 5.0;
    status = 'Passed';
  } else if (score >= 60) {
    grade = 'B';
    point = 4.0;
    status = 'Passed';
  } else if (score >= 50) {
    grade = 'C';
    point = 3.0;
    status = 'Passed';
  } else if (score >= 45) {
    grade = 'D';
    point = 2.0;
    status = 'Passed';
  } else if (score >= 40) {
    grade = 'E';
    point = 1.0;
    status = 'Passed';
  } else {
    grade = 'F';
    point = 0.0;
    status = 'Carry Over';
  }

  const gp = Number((point * units).toFixed(2));

  return {
    test,
    exam,
    score,
    grade,
    gp,
    point,
    status
  };
}

/**
 * Clean empty fallback array (Zero Hardcoded Mock Data per AGENTS.md)
 */
export const SEED_RESULTS = [];

const LEGACY_SEED_IDS = new Set([
  'res-1', 'res-2', 'res-3', 'res-4', 'res-5',
  'res-6', 'res-7', 'res-8', 'res-9', 'res-10', 'res-11'
]);

function scrubLegacySeedResults(list) {
  if (!Array.isArray(list)) return [];
  return list.filter(
    (r) =>
      r &&
      !LEGACY_SEED_IDS.has(String(r.id || '')) &&
      !(String(r.matric_number || '') === '20221234567' && String(r.student_name || '') === 'Daniel Chukwuka')
  );
}

export function getLocalResults() {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY_RESULTS);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const cleaned = scrubLegacySeedResults(parsed);
    if (cleaned.length !== parsed.length) {
      localStorage.setItem(STORAGE_KEY_RESULTS, JSON.stringify(cleaned));
    }
    return cleaned;
  } catch (e) {
    return [];
  }
}

export function saveLocalResults(results, { notify = true } = {}) {
  if (typeof window === 'undefined') return;
  try {
    const cleaned = scrubLegacySeedResults(results);
    localStorage.setItem(STORAGE_KEY_RESULTS, JSON.stringify(cleaned));
    if (notify) {
      window.dispatchEvent(new Event('nacos_results_updated'));
    }
  } catch (e) {
    console.warn('Failed to save results locally:', e);
  }
}

/**
 * Fetch all results for a student grouped by semester & level
 */
export async function fetchResultsForStudent(matricOrRegNo) {
  if (!matricOrRegNo) return { data: [], error: null };
  const cleanId = String(matricOrRegNo).trim().toLowerCase();

  // Try Supabase first
  try {
    if (supabase) {
      const { data, error } = await supabase
        .from('student_results')
        .select('id, matric_number, student_name, course_code, course_title, units, score, grade, gp, semester, level, session, test, exam, status, created_at')
        .ilike('matric_number', cleanId);
      if (!error && Array.isArray(data) && data.length > 0) {
        return { data, error: null };
      }
    }
  } catch (e) {}

  // Local fallback
  const all = getLocalResults();
  const matched = all.filter(r => 
    (r.matric_number && r.matric_number.toLowerCase() === cleanId) ||
    (r.registration_number && r.registration_number.toLowerCase() === cleanId)
  );

  // Return only matched records for this specific student; if none exist, return []
  return { 
    data: matched, 
    error: null 
  };
}

function normalizeAdminCatalogResult(r) {
  if (!r) return null;
  const units = Number(r.units ?? r.credit_units) || 3;
  const rawLvl = String(r.level ?? '100');
  const numLevel = parseInt(rawLvl.replace(/\D/g, ''), 10) || 100;
  const grade = String(r.grade || 'F').trim().toUpperCase();
  const point =
    r.grade_point != null && !isNaN(Number(r.grade_point))
      ? Number(r.grade_point)
      : letterGradeToPoint(grade);
  const gp =
    r.gp != null && !isNaN(Number(r.gp))
      ? Number(r.gp)
      : r.quality_points != null && !isNaN(Number(r.quality_points))
        ? Number(r.quality_points)
        : calculateQualityPoints(units, point);
  const rawSem = String(r.semester || '1st Semester').trim();
  const semester =
    rawSem.toLowerCase().includes('second') || rawSem.toLowerCase().includes('2nd')
      ? '2nd Semester'
      : '1st Semester';

  return {
    ...r,
    id: r.id,
    matric_number: String(r.matric_number || r.registration_number || '').trim().toUpperCase(),
    student_name: r.student_name || 'Student',
    course_code: String(r.course_code || '').trim().toUpperCase(),
    course_title: r.course_title || r.course_code || '',
    units,
    credit_units: units,
    level: numLevel,
    semester,
    session: String(r.session || r.academic_session || '2026/2027').trim(),
    entry_mode: r.entry_mode || (r.score != null && r.score !== '' ? 'score' : 'grade'),
    test: r.test != null && r.test !== '' ? Number(r.test) : null,
    exam: r.exam != null && r.exam !== '' ? Number(r.exam) : null,
    score: r.score != null && r.score !== '' ? Number(r.score) : null,
    grade,
    grade_point: point,
    quality_points: gp,
    gp,
    status: r.status || (grade === 'F' ? 'Carry Over' : 'Passed')
  };
}

/**
 * Admin: Query results catalog with filters
 */
export async function adminFetchResultsCatalog(options = {}) {
  const { level = null, semester = null, courseCode = null, session = null, search = '' } = options;

  let list = [];
  let dbQueriedSuccessfully = false;

  // 1. Authoritative query from Supabase (schema-resilient across extended & base columns; notify: false prevents read loops!)
  try {
    if (supabase) {
      const columnSets = [
        'id, registration_number, matric_number, student_name, course_code, course_title, credit_units, units, score, test, exam, grade, grade_point, quality_points, gp, status, semester, level, academic_session, session, created_at',
        'id, registration_number, matric_number, student_name, course_code, course_title, credit_units, score, grade, grade_point, quality_points, semester, level, academic_session, created_at',
        'id, matric_number, student_name, course_code, course_title, units, level, semester, session, test, exam, score, grade, gp, status, created_at'
      ];

      for (const cols of columnSets) {
        let query = supabase.from('student_results').select(cols).order('created_at', { ascending: false });
        if (courseCode && courseCode !== 'All') {
          query = query.eq('course_code', courseCode.toUpperCase().trim());
        }
        const { data, error } = await query;
        if (!error && Array.isArray(data)) {
          dbQueriedSuccessfully = true;
          list = scrubLegacySeedResults(data).map(normalizeAdminCatalogResult).filter(Boolean);
          saveLocalResults(list, { notify: false });
          break;
        }
      }
    }
  } catch (err) {
    console.warn('Supabase student_results query warning:', err);
  }

  // 2. Fallback to local storage ONLY if database was unreachable
  if (!dbQueriedSuccessfully && list.length === 0) {
    list = getLocalResults().map(normalizeAdminCatalogResult).filter(Boolean);
  }

  if (level) {
    const cleanLevel = parseInt(String(level).replace(/[^0-9]/g, ''), 10);
    if (!isNaN(cleanLevel)) {
      list = list.filter(r => Number(r.level) === cleanLevel);
    }
  }

  if (semester && semester !== 'All') {
    const cleanSem = semester.toLowerCase();
    list = list.filter(r => (r.semester || '').toLowerCase().includes(cleanSem));
  }

  if (courseCode && courseCode !== 'All') {
    const cleanCode = courseCode.toUpperCase().trim();
    list = list.filter(r => (r.course_code || '').toUpperCase() === cleanCode);
  }

  if (session && session !== 'All') {
    list = list.filter(r => (r.session || '').toLowerCase() === session.toLowerCase());
  }

  if (search && search.trim()) {
    const q = search.toLowerCase();
    list = list.filter(r => 
      (r.matric_number || '').toLowerCase().includes(q) ||
      (r.student_name || '').toLowerCase().includes(q) ||
      (r.course_code || '').toLowerCase().includes(q) ||
      (r.course_title || '').toLowerCase().includes(q)
    );
  }

  return { data: list, error: null };
}

function ensureResultUuid(candidateId) {
  if (
    typeof candidateId === 'string' &&
    /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/.test(candidateId)
  ) {
    return candidateId;
  }
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

/**
 * Admin: Save or update a single student's course grade
 */
export async function adminSaveSingleResult(resultData) {
  const units = parseInt(resultData.units, 10) || 3;
  const entryMode = resultData.entry_mode === 'grade' ? 'grade' : 'score';

  let gradeCalc;
  if (entryMode === 'grade') {
    const cleanGrade = validateGrade(resultData.grade) ? String(resultData.grade).trim().toUpperCase() : 'A';
    const point = letterGradeToPoint(cleanGrade);
    const gp = Number((point * units).toFixed(2));
    gradeCalc = {
      test: null,
      exam: null,
      score: null,
      grade: cleanGrade,
      point,
      gp,
      status: cleanGrade === 'F' ? 'Carry Over' : 'Passed'
    };
  } else {
    gradeCalc = calculateFutoGrade(resultData.test, resultData.exam, units);
  }

  const id = ensureResultUuid(resultData.id);
  const cleanLevel = parseInt(String(resultData.level || 100).replace(/[^0-9]/g, ''), 10) || 100;
  const matric = String(resultData.matric_number || '').trim().toUpperCase();
  const session = String(resultData.session || '2026/2027').trim();
  const semester = resultData.semester || '1st Semester';
  const now = new Date().toISOString();

  const record = {
    id,
    matric_number: matric,
    student_name: String(resultData.student_name || 'Department Student').trim(),
    course_code: String(resultData.course_code || '').trim().toUpperCase(),
    course_title: String(resultData.course_title || '').trim(),
    units,
    level: cleanLevel,
    semester,
    session,
    entry_mode: entryMode,
    test: gradeCalc.test,
    exam: gradeCalc.exam,
    score: gradeCalc.score,
    grade: gradeCalc.grade,
    grade_point: gradeCalc.point,
    quality_points: gradeCalc.gp,
    gp: gradeCalc.gp,
    status: gradeCalc.status,
    updated_at: now
  };

  try {
    if (supabase) {
      const extendedPayload = {
        ...record,
        student_id: matric,
        registration_number: matric,
        credit_units: units,
        academic_session: session,
        entry_mode: entryMode,
        grade_point: gradeCalc.point,
        quality_points: gradeCalc.gp
      };
      const { error } = await supabase.from('student_results').upsert([extendedPayload]);
      if (error) {
        const baseFallback = {
          id,
          matric_number: matric,
          student_name: record.student_name,
          course_code: record.course_code,
          course_title: record.course_title,
          units,
          level: cleanLevel,
          semester,
          session,
          test: gradeCalc.test,
          exam: gradeCalc.exam,
          score: gradeCalc.score,
          grade: gradeCalc.grade,
          gp: gradeCalc.gp,
          status: gradeCalc.status,
          updated_at: now
        };
        await supabase.from('student_results').upsert([baseFallback]);
      }
    }
  } catch (e) {}

  const current = getLocalResults();
  const existingIdx = current.findIndex(r => 
    (r.id === id) || 
    (r.matric_number === record.matric_number && r.course_code === record.course_code && r.session === record.session)
  );

  if (existingIdx !== -1) {
    current[existingIdx] = { ...current[existingIdx], ...record };
  } else {
    current.unshift(record);
  }

  saveLocalResults(current, { notify: true });

  return { success: true, data: record };
}

/**
 * Admin: Batch Upload Grades (from CSV parsing)
 * Expects array of { matric_number, student_name, course_code, course_title, units, level, semester, session, test, exam }
 */
export async function adminUploadResultsBatch(records = []) {
  if (!Array.isArray(records) || records.length === 0) {
    return { success: false, error: 'No records provided for upload' };
  }

  const current = getLocalResults();
  const processed = [];
  const extendedProcessed = [];
  const now = new Date().toISOString();

  for (const item of records) {
    if (!item.matric_number || !item.course_code) continue;
    const units = parseInt(item.units, 10) || 3;
    const gradeCalc = calculateFutoGrade(item.test, item.exam, units);
    const cleanLevel = parseInt(String(item.level || 100).replace(/[^0-9]/g, ''), 10) || 100;
    const matric = String(item.matric_number).trim().toUpperCase();
    const session = String(item.session || '2026/2027').trim();

    const record = {
      id: ensureResultUuid(item.id),
      matric_number: matric,
      student_name: String(item.student_name || 'Department Student').trim(),
      course_code: String(item.course_code).trim().toUpperCase(),
      course_title: String(item.course_title || item.course_code).trim(),
      units,
      level: cleanLevel,
      semester: item.semester || '1st Semester',
      session,
      test: gradeCalc.test,
      exam: gradeCalc.exam,
      score: gradeCalc.score,
      grade: gradeCalc.grade,
      gp: gradeCalc.gp,
      status: gradeCalc.status,
      updated_at: now
    };

    const existingIdx = current.findIndex(r => 
      r.matric_number === record.matric_number && 
      r.course_code === record.course_code && 
      r.session === record.session
    );

    if (existingIdx !== -1) {
      record.id = ensureResultUuid(current[existingIdx].id);
      current[existingIdx] = { ...current[existingIdx], ...record };
    } else {
      current.unshift(record);
    }

    processed.push(record);
    extendedProcessed.push({
      ...record,
      student_id: matric,
      registration_number: matric,
      credit_units: units,
      academic_session: session,
      entry_mode: 'score',
      grade_point: gradeCalc.point,
      quality_points: gradeCalc.gp
    });
  }

  try {
    if (supabase && processed.length > 0) {
      const { error } = await supabase.from('student_results').upsert(extendedProcessed);
      if (error) {
        await supabase.from('student_results').upsert(processed);
      }
    }
  } catch (e) {}

  saveLocalResults(current, { notify: true });

  return { success: true, count: processed.length, data: processed };
}

/**
 * Admin: Delete a student result record
 */
export async function adminDeleteResult(id) {
  try {
    if (supabase) {
      await supabase.from('student_results').delete().eq('id', id);
    }
  } catch (e) {}

  const current = getLocalResults();
  const filtered = current.filter(r => r.id !== id);
  saveLocalResults(filtered, { notify: true });

  return { success: true };
}

/**
 * Broadcast student result update across tabs
 */
function broadcastStudentResultUpdate(action, payload) {
  if (typeof window !== 'undefined') {
    try {
      window.dispatchEvent(new CustomEvent('nacos_results_updated', { detail: { action, payload } }));
    } catch (_) {}

    if (typeof BroadcastChannel !== 'undefined') {
      try {
        const channel = new BroadcastChannel('nacos_results_sync');
        channel.postMessage({ action, payload, timestamp: Date.now() });
        channel.close();
      } catch (_) {}
    }
  }
}

let _memoryStudentResults = [];

/**
 * Get locally cached student results
 */
function getLocalStudentResults() {
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      const raw = localStorage.getItem(STORAGE_KEY_STUDENT_RESULTS);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch (_) {}
  }
  return _memoryStudentResults;
}

/**
 * Save locally cached student results
 */
function saveLocalStudentResults(results) {
  _memoryStudentResults = Array.isArray(results) ? results : [];
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      localStorage.setItem(STORAGE_KEY_STUDENT_RESULTS, JSON.stringify(results));
    } catch (_) {}
  }
}

/**
 * Normalizes a student result record to a unified shape
 */
export function normalizeStudentResult(r) {
  if (!r) return null;
  const units = Number(r.credit_units ?? r.units) || 3;
  const grade = r.grade || (r.score !== null && r.score !== undefined ? scoreToGrade(Number(r.score)).grade : 'A');
  const gradePoint = r.grade_point !== undefined && r.grade_point !== null 
    ? Number(r.grade_point) 
    : (r.gp !== undefined && r.gp !== null ? (Number(r.gp) / units) : letterGradeToPoint(grade));
  const qualityPoints = r.quality_points !== undefined && r.quality_points !== null
    ? Number(r.quality_points)
    : (r.gp !== undefined && r.gp !== null ? Number(r.gp) : calculateQualityPoints(units, gradePoint));

  const regNo = (r.registration_number || r.matric_number || '').trim().toUpperCase();
  const session = String(r.academic_session || r.session || '2026/2027').trim();
  const rawSem = String(r.semester || 'First Semester').trim();
  const semester = rawSem.toLowerCase().includes('second') || rawSem.toLowerCase().includes('rain')
    ? 'Second Semester'
    : 'First Semester';
  const rawLvl = String(r.level || '100 Level').trim();
  const numLevel = parseInt(rawLvl.replace(/\D/g, ''), 10) || 100;
  const level = `${numLevel} Level`;
  const code = String(r.course_code || '').trim().toUpperCase();

  return {
    id: r.id,
    student_id: r.student_id || regNo,
    user_id: r.user_id || null,
    registration_number: regNo,
    matric_number: regNo,
    student_name: r.student_name || 'Student',
    course_id: r.course_id || null,
    course_code: code,
    course_title: r.course_title || code,
    credit_units: units,
    units,
    level,
    numericLevel: numLevel,
    semester,
    academic_session: session,
    session,
    entry_mode: r.entry_mode || (r.score !== null && r.score !== undefined && r.score !== '' ? 'score' : 'grade'),
    score: r.score !== null && r.score !== undefined ? Number(r.score) : null,
    test: r.test !== undefined ? Number(r.test) : null,
    exam: r.exam !== undefined ? Number(r.exam) : null,
    grade,
    grade_point: gradePoint,
    quality_points: qualityPoints,
    gp: qualityPoints,
    status: r.status || (grade === 'F' ? 'Carry Over' : 'Passed'),
    grading_scale_version: r.grading_scale_version || GRADING_SCALE_VERSION,
    created_at: r.created_at,
    updated_at: r.updated_at
  };
}

const STUDENT_RESULT_FULL_COLUMNS = 'id, student_id, user_id, registration_number, matric_number, student_name, course_id, course_code, course_title, credit_units, units, level, semester, academic_session, session, entry_mode, test, exam, score, grade, grade_point, quality_points, gp, status, grading_scale_version, created_at, updated_at';
const STUDENT_RESULT_BASE_COLUMNS = 'id, matric_number, student_name, course_code, course_title, units, level, semester, session, test, exam, score, grade, gp, status, created_at, updated_at';

/**
 * Build lookup maps for normalized student results
 */
export function buildStudentResultsMaps(resultsList = []) {
  const mapByCourseId = {};
  const mapByCourseCode = {};
  const mapByKey = {};

  for (const r of resultsList) {
    if (!r) continue;
    if (r.course_id) {
      mapByCourseId[r.course_id] = r;
    }
    if (r.course_code) {
      mapByCourseCode[r.course_code] = r;
    }
    const key = `${r.course_code}__${r.academic_session}__${r.semester}`;
    mapByKey[key] = r;
    const levelKey = `${r.course_code}__${r.level}__${r.academic_session}__${r.semester}`;
    mapByKey[levelKey] = r;
  }

  return { mapByCourseId, mapByCourseCode, mapByKey };
}

/**
 * Fetch all student-entered course results for an authenticated student
 * Authoritative source: public.student_results in Supabase
 */
export async function fetchStudentSavedResults(studentIdentifier) {
  if (!studentIdentifier) {
    return { data: [], mapByCourseId: {}, mapByCourseCode: {}, mapByKey: {}, error: null };
  }

  const cleanId = String(studentIdentifier).trim().toLowerCase();
  let resultsList = [];

  // 1. Authoritative Supabase query
  if (supabase) {
    try {
      // First attempt full column selection
      let queryResult = await supabase
        .from('student_results')
        .select('id, student_id, user_id, registration_number, matric_number, student_name, course_id, course_code, course_title, credit_units, level, semester, academic_session, entry_mode, score, grade, grade_point, quality_points, grading_scale_version, created_at, updated_at')
        .or(`registration_number.ilike.${cleanId},matric_number.ilike.${cleanId},student_id.eq.${cleanId}`)
        .order('created_at', { ascending: true });

      // If schema lacks newly proposed columns, fallback to existing base columns
      if (queryResult.error && (
        queryResult.error.code === '42703' || 
        queryResult.error.code === 'PGRST204' || 
        queryResult.error.message?.includes('does not exist') || 
        queryResult.error.message?.includes('Could not find')
      )) {
        queryResult = await supabase
          .from('student_results')
          .select(STUDENT_RESULT_BASE_COLUMNS)
          .ilike('matric_number', cleanId)
          .order('created_at', { ascending: true });
      }

      if (!queryResult.error && Array.isArray(queryResult.data)) {
        resultsList = queryResult.data.map(normalizeStudentResult).filter(Boolean);
        // Merge into local cache
        const local = getLocalStudentResults().filter(
          r => (r.registration_number && r.registration_number.toLowerCase() !== cleanId) &&
               (r.matric_number && r.matric_number.toLowerCase() !== cleanId)
        );
        saveLocalStudentResults([...local, ...resultsList]);
      }
    } catch (dbErr) {
      console.warn('[Results] Supabase query notice:', dbErr.message);
    }
  }

  // 2. Fallback to local cache if offline or database check returned empty
  if (resultsList.length === 0) {
    const allLocal = getLocalStudentResults();
    resultsList = allLocal
      .filter(
        r => (r.registration_number && r.registration_number.toLowerCase() === cleanId) ||
             (r.matric_number && r.matric_number.toLowerCase() === cleanId) ||
             (r.student_id && String(r.student_id).toLowerCase() === cleanId)
      )
      .map(normalizeStudentResult)
      .filter(Boolean);
  }

  // Build lookup maps
  const { mapByCourseId, mapByCourseCode, mapByKey } = buildStudentResultsMaps(resultsList);

  return {
    data: resultsList,
    mapByCourseId,
    mapByCourseCode,
    mapByKey,
    error: null
  };
}

/**
 * Persist or update a student's course result
 * Strictly enforces:
 * - 0-100 numerical score validation
 * - A-F letter grade validation
 * - 5-point Grade Point and Quality Points derivation
 * - Adaptive database persistence across existing and evolving schema
 */
export async function saveStudentCourseResult(payload, options = {}) {
  const regNo = String(payload.registrationNumber || payload.registration_number || payload.matric_number || '').trim().toUpperCase();
  const courseCode = String(payload.courseCode || payload.course_code || '').trim().toUpperCase();
  const courseId = payload.courseId || payload.course_id;

  if (!regNo) {
    return { success: false, error: 'Student registration number is required.' };
  }
  if (!courseCode && !courseId) {
    return { success: false, error: 'Course code or offering ID is required.' };
  }

  const entryMode = payload.entryMode === 'grade' || payload.entry_mode === 'grade' ? 'grade' : 'score';
  let scoreVal = null;
  let gradeVal = null;
  let gradePointVal = null;

  if (entryMode === 'score') {
    const rawScore = payload.score;
    if (!validateScore(rawScore)) {
      return { success: false, error: 'Please enter a valid score between 0 and 100.' };
    }
    scoreVal = Number(Number(rawScore).toFixed(2));
    const converted = scoreToGrade(scoreVal);
    gradeVal = converted.grade;
    gradePointVal = converted.point;
  } else {
    // Direct letter grade entry
    const rawGrade = String(payload.grade || '').trim().toUpperCase();
    if (!validateGrade(rawGrade)) {
      return { success: false, error: 'Please select a valid grade (A, B, C, D, E, or F).' };
    }
    gradeVal = rawGrade;
    gradePointVal = letterGradeToPoint(gradeVal);
    scoreVal = null; // Do not invent numerical score
  }

  const units = Math.max(1, parseInt(payload.creditUnits ?? payload.credit_units ?? payload.units, 10) || 3);
  const qualityPointsVal = calculateQualityPoints(units, gradePointVal);
  const now = new Date().toISOString();
  const session = String(payload.academicSession || payload.academic_session || payload.session || '2026/2027').trim();
  const rawSem = String(payload.semester || 'First Semester').trim();
  const semester = rawSem.toLowerCase().includes('second') || rawSem.toLowerCase().includes('rain')
    ? 'Second Semester'
    : 'First Semester';
  const rawLvl = String(payload.level || '100 Level').trim();
  const numLevel = parseInt(rawLvl.replace(/\D/g, ''), 10) || 100;
  const levelStr = `${numLevel} Level`;

  // Ensure UUID for id
  const isValidUuid = (val) => typeof val === 'string' && /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/.test(val);
  const generateUuid = () => {
    if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID();
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
      const r = Math.random() * 16 | 0;
      const v = c === 'x' ? r : (r & 0x3 | 0x8);
      return v.toString(16);
    });
  };

  const recordToPersist = {
    id: isValidUuid(payload.id) ? payload.id : generateUuid(),
    student_id: payload.userId || payload.studentId || regNo,
    user_id: isValidUuid(payload.userId) ? payload.userId : null,
    registration_number: regNo,
    matric_number: regNo,
    student_name: payload.studentName || payload.student_name || 'Student',
    course_id: isValidUuid(courseId) ? courseId : null,
    course_code: courseCode,
    course_title: String(payload.courseTitle || payload.course_title || courseCode).trim(),
    credit_units: units,
    units,
    level: numLevel,
    semester,
    academic_session: session,
    session,
    entry_mode: entryMode,
    score: scoreVal,
    test: scoreVal !== null ? Math.round(scoreVal * 0.3) : null,
    exam: scoreVal !== null ? Math.round(scoreVal * 0.7) : null,
    grade: gradeVal,
    grade_point: gradePointVal,
    quality_points: qualityPointsVal,
    gp: qualityPointsVal,
    status: gradeVal === 'F' ? 'Carry Over' : 'Passed',
    grading_scale_version: GRADING_SCALE_VERSION,
    updated_at: now
  };

  let savedRecord = normalizeStudentResult(recordToPersist);

  // 1. Authoritative Supabase save
  if (supabase) {
    try {
      // Find existing row scoped strictly by student + course_code + level + semester + academic_session (or explicit record id)
      let existingDbId = isValidUuid(payload.id) ? payload.id : null;
      if (!existingDbId) {
        try {
          const { data: exRows } = await supabase
            .from('student_results')
            .select('id, level, semester, academic_session, session')
            .or(`matric_number.ilike.${regNo},registration_number.ilike.${regNo}`)
            .eq('course_code', courseCode);
          if (Array.isArray(exRows)) {
            const match = exRows.find((row) => {
              const rLvl = parseInt(String(row.level || '100').replace(/\D/g, ''), 10) || 100;
              const rSem = String(row.semester || '').toLowerCase().includes('second') ? 'Second Semester' : 'First Semester';
              const rSess = String(row.academic_session || row.session || session).trim();
              return rLvl === numLevel && rSem === semester && rSess === session;
            });
            if (match?.id) existingDbId = match.id;
          }
        } catch (_) {
          try {
            const { data: exRows } = await supabase
              .from('student_results')
              .select('id, level, semester, session')
              .ilike('matric_number', regNo)
              .eq('course_code', courseCode);
            if (Array.isArray(exRows)) {
              const match = exRows.find((row) => {
                const rLvl = parseInt(String(row.level || '100').replace(/\D/g, ''), 10) || 100;
                const rSem = String(row.semester || '').toLowerCase().includes('second') ? 'Second Semester' : 'First Semester';
                const rSess = String(row.session || session).trim();
                return rLvl === numLevel && rSem === semester && rSess === session;
              });
              if (match?.id) existingDbId = match.id;
            }
          } catch (_) {}
        }
      }

      if (existingDbId) {
        recordToPersist.id = existingDbId;
      }

      // Try saving full columns
      let saveRes;
      if (existingDbId) {
        saveRes = await supabase.from('student_results').update(recordToPersist).eq('id', existingDbId).select(STUDENT_RESULT_FULL_COLUMNS).single();
      } else {
        saveRes = await supabase.from('student_results').insert([recordToPersist]).select(STUDENT_RESULT_FULL_COLUMNS).single();
      }

      // If full columns fail because schema lacks extended columns, save base columns
      if (saveRes.error && (
        saveRes.error.code === '42703' || 
        saveRes.error.code === 'PGRST204' || 
        saveRes.error.message?.includes('does not exist') || 
        saveRes.error.message?.includes('Could not find')
      )) {
        const baseRecord = {
          id: recordToPersist.id,
          matric_number: regNo,
          student_name: recordToPersist.student_name,
          course_code: courseCode,
          course_title: recordToPersist.course_title,
          units,
          level: numLevel,
          semester,
          session,
          score: scoreVal,
          test: recordToPersist.test,
          exam: recordToPersist.exam,
          grade: gradeVal,
          gp: qualityPointsVal,
          status: recordToPersist.status,
          updated_at: now
        };

        if (existingDbId) {
          saveRes = await supabase.from('student_results').update(baseRecord).eq('id', existingDbId).select(STUDENT_RESULT_BASE_COLUMNS).single();
        } else {
          saveRes = await supabase.from('student_results').insert([baseRecord]).select(STUDENT_RESULT_BASE_COLUMNS).single();
        }
      }

      if (saveRes.error) {
        console.error('[Results] Supabase save error:', saveRes.error.message || saveRes.error);
        return { success: false, error: saveRes.error.message || 'Database save failed.' };
      }
      if (saveRes.data) {
        savedRecord = normalizeStudentResult(saveRes.data);
      }
    } catch (e) {
      console.error('[Results] Database save exception:', e);
      return { success: false, error: e.message || 'Database save exception.' };
    }
  }

  // 2. Update local storage cache (scoped strictly by student + level + semester + session + course_code)
  const localList = getLocalStudentResults();
  const existingIdx = localList.findIndex((r) => {
    const rReg = String(r.registration_number || r.matric_number || '').trim().toUpperCase();
    if (rReg !== regNo) return false;
    if (r.id === savedRecord.id) return true;
    const rLvl = parseInt(String(r.level || '100').replace(/\D/g, ''), 10) || 100;
    const rSem = String(r.semester || '').toLowerCase().includes('second') ? 'Second Semester' : 'First Semester';
    const rSess = String(r.academic_session || r.session || session).trim();
    return r.course_code === courseCode && rLvl === numLevel && rSem === semester && rSess === session;
  });

  if (existingIdx !== -1) {
    localList[existingIdx] = { ...localList[existingIdx], ...savedRecord };
  } else {
    localList.unshift(savedRecord);
  }
  saveLocalStudentResults(localList);

  // 3. Invalidate student clearance cache so dashboard metrics update synchronously
  try {
    const { invalidateStudentDataCache } = await import('./studentDataCache.js');
    if (invalidateStudentDataCache) invalidateStudentDataCache();
  } catch (_) {}

  // 4. Broadcast real-time update (unless suppressed by batch caller)
  if (!options?.silentBroadcast) {
    broadcastStudentResultUpdate('save', savedRecord);
  }

  return {
    success: true,
    data: savedRecord
  };
}

/**
 * Batch save an array of student course results
 */
export async function batchSaveStudentCourseResults(resultsArray = []) {
  if (!Array.isArray(resultsArray) || resultsArray.length === 0) {
    return { success: true, count: 0, data: [] };
  }

  const savedList = [];
  const errors = [];
  for (const item of resultsArray) {
    const res = await saveStudentCourseResult(item, { silentBroadcast: true });
    if (res.success && res.data) {
      savedList.push(res.data);
    } else if (res.error) {
      errors.push(res.error);
    }
  }

  if (savedList.length > 0) {
    broadcastStudentResultUpdate('batch_save', savedList);
  }

  if (savedList.length === 0 && errors.length > 0) {
    return {
      success: false,
      count: 0,
      data: [],
      error: errors[0]
    };
  }

  return {
    success: true,
    count: savedList.length,
    data: savedList,
    ...(errors.length > 0 ? { partialError: errors[0] } : {})
  };
}

/**
 * Delete a student's course result
 */
export async function deleteStudentCourseResult({ registrationNumber, courseId, courseCode, resultId }) {
  const regNo = String(registrationNumber || '').trim().toUpperCase();
  const cCode = String(courseCode || '').trim().toUpperCase();

  if (supabase) {
    try {
      let query = supabase.from('student_results').delete();
      if (resultId) {
        query = query.eq('id', resultId);
      } else if (regNo && cCode) {
        query = query.or(`matric_number.ilike.${regNo},registration_number.ilike.${regNo}`).eq('course_code', cCode);
      } else if (regNo && courseId) {
        query = query.or(`matric_number.ilike.${regNo},registration_number.ilike.${regNo}`).eq('course_id', courseId);
      }
      await query;
    } catch (_) {}
  }

  // Update local cache
  const localList = getLocalStudentResults();
  const filtered = localList.filter(r => {
    if (resultId && r.id === resultId) return false;
    const rReg = (r.registration_number || r.matric_number || '').toUpperCase();
    if (rReg === regNo && ((courseId && r.course_id === courseId) || (cCode && r.course_code === cCode))) return false;
    return true;
  });
  saveLocalStudentResults(filtered);

  // Invalidate student clearance cache
  try {
    const { invalidateStudentDataCache } = await import('./studentDataCache.js');
    if (invalidateStudentDataCache) invalidateStudentDataCache();
  } catch (_) {}

  broadcastStudentResultUpdate('delete', { registrationNumber: regNo, courseId, courseCode, resultId });
  return { success: true };
}

