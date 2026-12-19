/**
 * @file courses.js
 * Official Database-Driven Registered Courses Management Service for NACOS FUTO.
 * Handles curriculum management, admin course operations, grouping by level/session/semester,
 * and academic progression eligibility filtering.
 * 
 * Strict Database Source: Zero hardcoded mock data. Fallbacks cleanly default to [].
 */

import { supabase } from './client.js';
import { publishRealtimeSync } from './realtimeSync.js';
import { 
  getActiveAcademicSession, 
  getActiveAcademicSemester,
  parseSessionYears,
  getAcademicSession,
  getEligibleAcademicRecords 
} from '@nacos/config/academic';

/**
 * Normalizes course record from Supabase table
 */
export function normalizeCourseRecord(c) {
  if (!c) return null;
  const rawLvl = c.level != null ? String(c.level).trim() : '100 Level';
  const numMatch = rawLvl.match(/\d{3}/);
  const numLevel = numMatch ? parseInt(numMatch[0], 10) : 100;
  const normalizedLevel = `${numLevel} Level`;
  
  const rawSemester = String(c.semester || 'First Semester').trim();
  const normalizedSemester = rawSemester.toLowerCase().includes('second') || rawSemester.toLowerCase().includes('rain')
    ? 'Second Semester'
    : 'First Semester';

  const units = parseInt(c.credit_units ?? c.units, 10) || 3;
  const session = String(c.academic_session || c.session || getActiveAcademicSession()).trim();

  let syllabusArray = [];
  if (Array.isArray(c.syllabus)) {
    syllabusArray = c.syllabus;
  } else if (typeof c.syllabus === 'string') {
    try {
      const parsed = JSON.parse(c.syllabus);
      if (Array.isArray(parsed)) syllabusArray = parsed;
      else syllabusArray = c.syllabus.split('\n').map(s => s.trim()).filter(Boolean);
    } catch (_) {
      syllabusArray = c.syllabus.split('\n').map(s => s.trim()).filter(Boolean);
    }
  }

  return {
    id: c.id,
    code: String(c.code || '').trim().toUpperCase(),
    course_code: String(c.code || '').trim().toUpperCase(),
    title: String(c.title || '').trim(),
    course_title: String(c.title || '').trim(),
    credit_units: units,
    units,
    level: normalizedLevel,
    levelString: normalizedLevel,
    numericLevel: numLevel,
    levelNumber: Math.floor(numLevel / 100),
    semester: normalizedSemester,
    academic_session: session,
    session,
    curriculum: String(c.curriculum || 'BMAS').trim().toUpperCase(),
    course_type: c.course_type || c.type || 'Core / Compulsory',
    type: c.course_type || c.type || 'Core / Compulsory',
    lecturer: c.lecturer_name || c.lecturer || '',
    lecturer_name: c.lecturer_name || c.lecturer || '',
    office: c.office || '',
    prerequisites: c.prerequisites || 'None',
    description: c.description || '',
    syllabus: syllabusArray,
    is_elective: Boolean(c.is_elective),
    created_by: c.created_by || null,
    created_at: c.created_at || null,
    updated_at: c.updated_at || null
  };
}

/**
 * Broadcast course updates across tabs
 */
function broadcastCourseUpdate(action, payload) {
  publishRealtimeSync('courses', { action, payload });
  if (typeof window !== 'undefined' && typeof BroadcastChannel !== 'undefined') {
    try {
      const channel = new BroadcastChannel('nacos_courses_sync');
      channel.postMessage({ action, payload, timestamp: Date.now() });
      channel.close();
    } catch (_) {}
  }
}

const FULL_COURSES_COLUMNS = 'id, code, title, credit_units, level, semester, academic_session, course_type, lecturer_name, office, prerequisites, description, syllabus, is_elective, created_by, created_at, updated_at';
const BASE_COURSES_COLUMNS = 'id, code, title, credit_units, level, semester, lecturer_name, description, syllabus, is_elective, created_at';

/**
 * Fetch courses from Supabase with optional level, session, semester, and search filters.
 * Returns empty array [] when no database records exist.
 * Fully resilient to schema evolutions (auto-detects base vs full column set).
 */
export async function fetchCourses(options = {}) {
  const { 
    level = null, 
    semester = null, 
    session = null, 
    academic_session = null, 
    search = '' 
  } = options;

  const targetSession = academic_session || session || null;

  try {
    if (!supabase) {
      return { data: [], error: 'Supabase client not initialized' };
    }

    const buildQuery = (columns) => {
      let q = supabase
        .from('courses')
        .select(columns)
        .order('level', { ascending: true })
        .order('semester', { ascending: true })
        .order('code', { ascending: true });

      if (level && String(level).toLowerCase() !== 'all') {
        const numMatch = String(level).match(/\d{3}/);
        if (numMatch) {
          const num = numMatch[0];
          q = q.or(`level.eq.${num} Level,level.eq.${num},level.ilike.%${num}%`);
        }
      }

      if (semester && String(semester).toLowerCase() !== 'all') {
        const isSecond = String(semester).toLowerCase().includes('second') || String(semester).toLowerCase().includes('rain');
        if (isSecond) {
          q = q.or('semester.ilike.%second%,semester.ilike.%rain%');
        } else {
          q = q.or('semester.ilike.%first%,semester.ilike.%harmattan%');
        }
      }

      if (columns.includes('academic_session') && targetSession && String(targetSession).toLowerCase() !== 'all') {
        q = q.eq('academic_session', targetSession);
      }

      return q;
    };

    let { data, error } = await buildQuery(FULL_COURSES_COLUMNS);

    // If schema lacks academic_session or extended columns, smoothly fallback to base columns
    if (error && (
      error.code === '42703' || 
      error.code === 'PGRST204' || 
      error.message?.includes('does not exist') || 
      error.message?.includes('Could not find') ||
      error.message?.includes('schema cache')
    )) {
      const fallbackResult = await buildQuery(BASE_COURSES_COLUMNS);
      data = fallbackResult.data;
      error = fallbackResult.error;
    }

    if (error) {
      console.warn('[Courses] Database query error:', error);
      return { data: [], error: error.message };
    }

    let normalized = (data || []).map(normalizeCourseRecord).filter(Boolean);

    // If targetSession filter was requested and database table lacked academic_session column,
    // filter normalized session in memory
    if (targetSession && String(targetSession).toLowerCase() !== 'all') {
      normalized = normalized.filter(c => !c.academic_session || c.academic_session === 'All' || c.academic_session === targetSession);
    }

    // Apply text search filtering if provided
    if (search && search.trim()) {
      const q = search.toLowerCase().trim();
      normalized = normalized.filter(c => 
        (c.code || '').toLowerCase().includes(q) ||
        (c.title || '').toLowerCase().includes(q) ||
        (c.lecturer || '').toLowerCase().includes(q) ||
        (c.description || '').toLowerCase().includes(q) ||
        (c.academic_session || '').toLowerCase().includes(q)
      );
    }

    return { data: normalized, error: null };
  } catch (err) {
    console.error('[Courses] Unexpected fetchCourses exception:', err);
    return { data: [], error: err.message };
  }
}

/**
 * Match courses from the catalog to an eligible academic record (level, session, semester).
 * Prefers exact session or 'All', and falls back to curriculum courses for that level & semester
 * (deduplicated by course code) so courses added by admins for a level always appear for eligible students.
 */
export function getMatchingCoursesForRecord(coursesList = [], rec = {}) {
  if (!Array.isArray(coursesList) || !rec) return [];
  const recLvlNum = rec.numericLevel
    ? Number(rec.numericLevel)
    : (rec.level ? parseInt(String(rec.level).replace(/\D/g, ''), 10) : null);
  const recSem = String(rec.semester || '').toLowerCase();
  const recSession = String(rec.academicSession || rec.session || '').trim();

  const levelAndSemMatches = coursesList.filter((c) => {
    if (!c) return false;
    const cLvlNum = c.numericLevel
      ? Number(c.numericLevel)
      : (c.level ? parseInt(String(c.level).replace(/\D/g, ''), 10) : null);
    const matchesLevel = recLvlNum ? cLvlNum === recLvlNum : true;
    const cSem = String(c.semester || '').toLowerCase();
    const matchesSemester =
      cSem === recSem ||
      (recSem.includes('first') && (cSem.includes('first') || cSem.includes('harmattan'))) ||
      (recSem.includes('second') && (cSem.includes('second') || cSem.includes('rain')));
    return matchesLevel && matchesSemester;
  });

  // Prefer exact session match, then 'All', then any session for that level/semester (deduped by code)
  const byCode = new Map();
  for (const c of levelAndSemMatches) {
    const codeKey = String(c.code || c.id || '').trim().toUpperCase();
    const cSess = String(c.academic_session || '').trim();
    const isExact = recSession && cSess === recSession;
    const isAll = !cSess || cSess.toLowerCase() === 'all';
    const rank = isExact ? 3 : isAll ? 2 : 1;

    const existing = byCode.get(codeKey);
    if (!existing || rank > existing.rank) {
      byCode.set(codeKey, { course: c, rank });
    }
  }

  return Array.from(byCode.values()).map((entry) => entry.course);
}

/**
 * Fetch and group courses by distinct (Level, Academic Session, Semester) combinations.
 * Used by the Admin Dashboard course management table and student overview.
 */
export async function fetchCourseOfferingsGrouped(options = {}) {
  const res = await fetchCourses(options);
  if (res.error || !Array.isArray(res.data)) {
    return { data: [], error: res.error || 'Failed to fetch course offerings' };
  }

  const map = new Map();

  for (const course of res.data) {
    const key = `${course.level}__${course.academic_session}__${course.semester}`;
    if (!map.has(key)) {
      map.set(key, {
        key,
        level: course.level,
        levelString: course.level,
        levelNumber: course.levelNumber,
        numericLevel: course.numericLevel,
        academicSession: course.academic_session,
        session: course.academic_session,
        semester: course.semester,
        courseCount: 0,
        totalUnits: 0,
        courses: []
      });
    }

    const group = map.get(key);
    group.courses.push(course);
    group.courseCount += 1;
    group.totalUnits += (Number(course.credit_units) || 0);
  }

  // Convert to sorted array (Session desc, Level asc, Semester asc)
  const groupedList = Array.from(map.values()).sort((a, b) => {
    const sessA = parseSessionYears(a.academicSession).startYear;
    const sessB = parseSessionYears(b.academicSession).startYear;
    if (sessB !== sessA) return sessB - sessA; // newest session first
    if (a.numericLevel !== b.numericLevel) return a.numericLevel - b.numericLevel;
    return a.semester.localeCompare(b.semester);
  });

  return { data: groupedList, error: null };
}

/**
 * Fetch courses for an exact level, session, and semester offering
 */
export async function fetchOfferingCourseDetails({ level, academicSession, academic_session, session, semester }) {
  const resolvedSession = academicSession || academic_session || session || getActiveAcademicSession();
  const res = await fetchCourses({
    level,
    semester,
    session: resolvedSession
  });

  const courses = res.data || [];
  const totalCourses = courses.length;
  const totalUnits = courses.reduce((acc, c) => acc + (Number(c.credit_units) || 0), 0);

  return {
    courses,
    totalCourses,
    totalUnits,
    level,
    academicSession: resolvedSession,
    semester,
    error: res.error
  };
}

/**
 * Admin: Create a new course with rigorous database validation & duplicate check
 */
export async function adminCreateCourse(courseData) {
  if (!supabase) {
    return { success: false, error: 'Supabase client not connected.' };
  }

  const code = String(courseData.code || '').trim().toUpperCase();
  const title = String(courseData.title || '').trim();
  if (!code) return { success: false, error: 'Course code is required (e.g. CSC 101).' };
  if (!title) return { success: false, error: 'Course title is required.' };

  const rawLvl = String(courseData.level || 100);
  const numLvl = parseInt(rawLvl.replace(/\D/g, ''), 10) || 100;
  const level = `${numLvl} Level`;

  const rawSem = String(courseData.semester || 'First Semester').trim();
  const semester = rawSem.toLowerCase().includes('second') ? 'Second Semester' : 'First Semester';

  const rawSess = String(courseData.academic_session || courseData.session || getActiveAcademicSession()).trim();
  const session = rawSess.toLowerCase() === 'all' ? 'All' : rawSess;
  const units = Math.max(1, parseInt(courseData.credit_units ?? courseData.units, 10) || 3);
  const courseType = String(courseData.course_type || courseData.type || 'Core / Compulsory').trim();

  // 1. Prevent duplicate entries for same course code, level, semester, and academic session
  let existing = null;
  try {
    const { data: dupRows } = await supabase
      .from('courses')
      .select('id, code, level, semester, academic_session')
      .eq('code', code)
      .ilike('level', `%${numLvl}%`)
      .ilike('semester', `%${semester.replace(' Semester', '')}%`)
      .eq('academic_session', session)
      .limit(1);
    existing = Array.isArray(dupRows) && dupRows.length > 0 ? dupRows[0] : null;
  } catch (_) {}

  if (existing) {
    return {
      success: false,
      error: `Course code "${code}" is already registered for ${level}, ${semester} (${session}). Please edit the existing entry or use a different course code.`
    };
  }

  // Format syllabus
  let syllabusText = '';
  if (Array.isArray(courseData.syllabus)) {
    syllabusText = courseData.syllabus.join('\n');
  } else if (typeof courseData.syllabus === 'string') {
    syllabusText = courseData.syllabus.trim();
  }

  const newRow = {
    code,
    title,
    credit_units: units,
    level,
    semester,
    academic_session: session,
    course_type: courseType,
    lecturer_name: String(courseData.lecturer_name || courseData.lecturer || '').trim(),
    office: String(courseData.office || '').trim(),
    prerequisites: String(courseData.prerequisites || 'None').trim(),
    description: String(courseData.description || '').trim(),
    syllabus: syllabusText,
    is_elective: courseType.toLowerCase().includes('elective') || Boolean(courseData.is_elective),
    created_by: courseData.created_by || 'portal_admin',
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString()
  };

  let inserted = null;
  const { data: fullInsert, error: insertErr } = await supabase
    .from('courses')
    .insert([newRow])
    .select()
    .single();

  if (insertErr && (
    insertErr.code === '42703' || 
    insertErr.code === 'PGRST204' || 
    insertErr.message?.includes('does not exist') || 
    insertErr.message?.includes('Could not find') ||
    insertErr.message?.includes('schema cache')
  )) {
    // If table schema lacks extended columns, gracefully insert base columns
    const baseRow = {
      code,
      title,
      credit_units: units,
      level,
      semester,
      lecturer_name: newRow.lecturer_name,
      description: newRow.description,
      syllabus: newRow.syllabus,
      is_elective: newRow.is_elective,
      created_at: newRow.created_at
    };
    const { data: baseInsert, error: baseErr } = await supabase
      .from('courses')
      .insert([baseRow])
      .select()
      .single();

    if (baseErr) {
      console.error('[Courses] Error inserting course base row:', baseErr);
      return { success: false, error: baseErr.message || 'Failed to save course to database.' };
    }
    inserted = { ...newRow, ...baseInsert };
  } else if (insertErr) {
    console.error('[Courses] Error inserting course:', insertErr);
    return { success: false, error: insertErr.message || 'Failed to save course to database.' };
  } else {
    inserted = fullInsert;
  }

  broadcastCourseUpdate('create', inserted);
  return { success: true, data: normalizeCourseRecord(inserted) };
}

/**
 * Admin: Update an existing course
 */
export async function adminUpdateCourse(id, updates = {}) {
  if (!supabase) {
    return { success: false, error: 'Supabase client not connected.' };
  }

  if (!id) return { success: false, error: 'Course ID is required for update.' };

  const cleanUpdates = {
    updated_at: new Date().toISOString()
  };

  if (updates.code) cleanUpdates.code = String(updates.code).trim().toUpperCase();
  if (updates.title) cleanUpdates.title = String(updates.title).trim();
  if (updates.credit_units != null || updates.units != null) {
    cleanUpdates.credit_units = Math.max(1, parseInt(updates.credit_units ?? updates.units, 10) || 3);
  }
  if (updates.level) {
    const num = parseInt(String(updates.level).replace(/\D/g, ''), 10) || 100;
    cleanUpdates.level = `${num} Level`;
  }
  if (updates.semester) {
    cleanUpdates.semester = String(updates.semester).toLowerCase().includes('second')
      ? 'Second Semester'
      : 'First Semester';
  }
  if (updates.academic_session || updates.session) {
    cleanUpdates.academic_session = String(updates.academic_session || updates.session).trim();
  }
  if (updates.course_type || updates.type) {
    cleanUpdates.course_type = String(updates.course_type || updates.type).trim();
  }
  if (updates.lecturer_name !== undefined || updates.lecturer !== undefined) {
    cleanUpdates.lecturer_name = String(updates.lecturer_name || updates.lecturer || '').trim();
  }
  if (updates.office !== undefined) cleanUpdates.office = String(updates.office || '').trim();
  if (updates.prerequisites !== undefined) cleanUpdates.prerequisites = String(updates.prerequisites || 'None').trim();
  if (updates.description !== undefined) cleanUpdates.description = String(updates.description || '').trim();
  if (updates.syllabus !== undefined) {
    cleanUpdates.syllabus = Array.isArray(updates.syllabus) 
      ? updates.syllabus.join('\n') 
      : String(updates.syllabus || '').trim();
  }
  if (updates.is_elective !== undefined) {
    cleanUpdates.is_elective = Boolean(updates.is_elective);
  }

  // If code, level, semester, or session changed, verify duplicate constraint scoped to exact (code, level, semester, session)
  if (cleanUpdates.code || cleanUpdates.academic_session || cleanUpdates.semester || cleanUpdates.level) {
    const { data: currentRow } = await supabase
      .from('courses')
      .select('code, level, semester, academic_session')
      .eq('id', id)
      .maybeSingle();

    const targetCode = cleanUpdates.code || currentRow?.code;
    const targetLevel = cleanUpdates.level || currentRow?.level;
    const targetSemester = cleanUpdates.semester || currentRow?.semester;
    const targetSession = cleanUpdates.academic_session || currentRow?.academic_session;

    if (targetCode && targetLevel && targetSemester && targetSession) {
      const targetNumLvl = parseInt(String(targetLevel).replace(/\D/g, ''), 10) || 100;
      const { data: existingDup } = await supabase
        .from('courses')
        .select('id')
        .eq('code', targetCode)
        .ilike('level', `%${targetNumLvl}%`)
        .ilike('semester', `%${String(targetSemester).replace(' Semester', '')}%`)
        .eq('academic_session', targetSession)
        .neq('id', id)
        .maybeSingle();

      if (existingDup) {
        return {
          success: false,
          error: `Another course with code "${targetCode}" already exists for ${targetLevel}, ${targetSemester} (${targetSession}).`
        };
      }
    }
  }

  let updated = null;
  const { data: fullUpdate, error: updateErr } = await supabase
    .from('courses')
    .update(cleanUpdates)
    .eq('id', id)
    .select()
    .single();

  if (updateErr && (
    updateErr.code === '42703' || 
    updateErr.code === 'PGRST204' || 
    updateErr.message?.includes('does not exist') || 
    updateErr.message?.includes('Could not find') ||
    updateErr.message?.includes('schema cache')
  )) {
    // If schema lacks extended columns, gracefully update base columns
    const baseUpdates = {
      code: cleanUpdates.code,
      title: cleanUpdates.title,
      credit_units: cleanUpdates.credit_units,
      level: cleanUpdates.level,
      semester: cleanUpdates.semester,
      lecturer_name: cleanUpdates.lecturer_name,
      description: cleanUpdates.description,
      syllabus: cleanUpdates.syllabus,
      is_elective: cleanUpdates.is_elective
    };
    Object.keys(baseUpdates).forEach(k => baseUpdates[k] === undefined && delete baseUpdates[k]);

    const { data: baseUpdate, error: baseErr } = await supabase
      .from('courses')
      .update(baseUpdates)
      .eq('id', id)
      .select()
      .single();

    if (baseErr) {
      console.error('[Courses] Error updating course base columns:', baseErr);
      return { success: false, error: baseErr.message || 'Failed to update course in database.' };
    }
    updated = { ...cleanUpdates, ...baseUpdate };
  } else if (updateErr) {
    console.error('[Courses] Error updating course:', updateErr);
    return { success: false, error: updateErr.message || 'Failed to update course in database.' };
  } else {
    updated = fullUpdate;
  }

  broadcastCourseUpdate('update', updated);
  return { success: true, data: normalizeCourseRecord(updated) };
}

/**
 * Admin: Delete a course with confirmation
 */
export async function adminDeleteCourse(id) {
  if (!supabase) {
    return { success: false, error: 'Supabase client not connected.' };
  }

  if (!id) return { success: false, error: 'Course ID is required for deletion.' };

  const { error } = await supabase
    .from('courses')
    .delete()
    .eq('id', id);

  if (error) {
    console.error('[Courses] Error deleting course:', error);
    return { success: false, error: error.message || 'Failed to delete course from database.' };
  }

  broadcastCourseUpdate('delete', { id });
  return { success: true };
}
