/**
 * NACOS FUTO Academic Year Configuration & Scalable Progression Engine
 * 
 * Provides centralized, scalable academic session management and dynamic
 * cohort progression calculation without hard-coded student levels or restrictive regexes.
 */

// Authoritative Baseline Academic Session Start Year (e.g. 2026 for the 2026/2027 Session)
export const DEFAULT_ACADEMIC_YEAR_START = 2026;
export const CURRENT_ACADEMIC_YEAR_START = DEFAULT_ACADEMIC_YEAR_START;
export const DEFAULT_PROGRAMME_DURATION = 5;

export const SUPPORTED_ACADEMIC_SESSIONS = [
  '2024/2025',
  '2025/2026',
  '2026/2027',
  '2027/2028',
  '2028/2029',
  '2029/2030',
  '2030/2031'
];

export const DEFAULT_ACADEMIC_SEMESTER = 'First Semester';
export const SUPPORTED_ACADEMIC_SEMESTERS = [
  'First Semester',
  'Second Semester'
];
export const SUPPORTED_SEMESTERS = SUPPORTED_ACADEMIC_SEMESTERS;

const SESSION_STORAGE_KEY = 'nacos_active_academic_session';
const SESSION_EVENT_NAME = 'nacos_academic_session_changed';
const SEMESTER_STORAGE_KEY = 'nacos_active_academic_semester';
const SEMESTER_EVENT_NAME = 'nacos_academic_semester_changed';

// In-memory active session state (initialized from localStorage in browser environments if available)
let _activeAcademicYearStart = DEFAULT_ACADEMIC_YEAR_START;
let _activeAcademicSemester = DEFAULT_ACADEMIC_SEMESTER;

if (typeof window !== 'undefined' && typeof localStorage !== 'undefined') {
  try {
    const saved = localStorage.getItem(SESSION_STORAGE_KEY);
    if (saved) {
      const parsed = parseInt(saved, 10);
      if (!isNaN(parsed) && parsed >= 2000 && parsed <= 2100) {
        _activeAcademicYearStart = parsed;
      }
    }
  } catch (_) {}

  try {
    const savedSem = localStorage.getItem(SEMESTER_STORAGE_KEY);
    if (savedSem && (savedSem === 'First Semester' || savedSem === 'Second Semester')) {
      _activeAcademicSemester = savedSem;
    }
  } catch (_) {}
}

/**
 * Format academic session string from start year
 * e.g. 2026 -> '2026/2027'
 */
export function getAcademicSession(yearStart = getActiveAcademicYearStart()) {
  const start = parseInt(yearStart, 10) || DEFAULT_ACADEMIC_YEAR_START;
  return `${start}/${start + 1}`;
}

/**
 * Parses an academic session string (e.g., '2026/2027' or '2026-2027') into start and end years
 */
export function parseSessionYears(sessionStr) {
  if (!sessionStr) {
    return {
      startYear: DEFAULT_ACADEMIC_YEAR_START,
      endYear: DEFAULT_ACADEMIC_YEAR_START + 1,
      sessionName: getAcademicSession(DEFAULT_ACADEMIC_YEAR_START)
    };
  }

  const cleaned = String(sessionStr).trim();
  const match = cleaned.match(/^(\d{4})[\/\-](\d{4})$/);
  if (match) {
    const startYear = parseInt(match[1], 10);
    const endYear = parseInt(match[2], 10);
    return {
      startYear,
      endYear,
      sessionName: `${startYear}/${endYear}`
    };
  }

  const singleYearMatch = cleaned.match(/^(\d{4})/);
  if (singleYearMatch) {
    const startYear = parseInt(singleYearMatch[1], 10);
    return {
      startYear,
      endYear: startYear + 1,
      sessionName: `${startYear}/${startYear + 1}`
    };
  }

  return {
    startYear: DEFAULT_ACADEMIC_YEAR_START,
    endYear: DEFAULT_ACADEMIC_YEAR_START + 1,
    sessionName: getAcademicSession(DEFAULT_ACADEMIC_YEAR_START)
  };
}

/**
 * Get currently active academic year start (e.g., 2026)
 */
export function getActiveAcademicYearStart() {
  return _activeAcademicYearStart;
}

/**
 * Get currently active academic session string (e.g., '2026/2027')
 */
export function getActiveAcademicSession() {
  return getAcademicSession(_activeAcademicYearStart);
}

/**
 * Set the active academic session system-wide
 * Accepts a year number (e.g. 2027) or a session string (e.g. '2027/2028')
 * Broadcasts change event so all open views immediately recompute student levels.
 */
const _sessionSubscribers = new Set();

if (typeof window !== 'undefined') {
  window.addEventListener(SESSION_EVENT_NAME, (e) => {
    const detail = e?.detail || {};
    const startYear = typeof detail === 'object' && detail.startYear != null
      ? detail.startYear
      : parseSessionYears(detail.sessionName || detail).startYear;
    if (startYear && startYear !== _activeAcademicYearStart) {
      _activeAcademicYearStart = startYear;
      const sessionName = getAcademicSession(startYear);
      const payload = {
        startYear,
        sessionName,
        session: sessionName,
        toString() { return sessionName; },
        valueOf() { return sessionName; }
      };
      _sessionSubscribers.forEach((cb) => {
        try { cb(payload, sessionName); } catch (_) {}
      });
    }
  });

  if (typeof BroadcastChannel !== 'undefined') {
    try {
      const channel = new BroadcastChannel('nacos_academic_session_sync');
      channel.onmessage = (event) => {
        const { startYear, sessionName } = event?.data || {};
        if (startYear && startYear !== _activeAcademicYearStart) {
          _activeAcademicYearStart = startYear;
          if (typeof localStorage !== 'undefined') {
            try { localStorage.setItem(SESSION_STORAGE_KEY, String(startYear)); } catch (_) {}
          }
          const sName = sessionName || getAcademicSession(startYear);
          const payload = {
            startYear,
            sessionName: sName,
            session: sName,
            toString() { return sName; },
            valueOf() { return sName; }
          };
          _sessionSubscribers.forEach((cb) => {
            try { cb(payload, sName); } catch (_) {}
          });
          window.dispatchEvent(new CustomEvent(SESSION_EVENT_NAME, { detail: payload }));
        }
      };
    } catch (_) {}
  }
}

/**
 * Set the active academic session system-wide
 * Accepts a year number (e.g. 2027) or a session string (e.g. '2027/2028')
 * Broadcasts change event so all open views immediately recompute student levels.
 */
export function setActiveAcademicSession(sessionOrYear) {
  let startYear = DEFAULT_ACADEMIC_YEAR_START;

  if (typeof sessionOrYear === 'number') {
    startYear = sessionOrYear;
  } else if (typeof sessionOrYear === 'string') {
    const parsed = parseSessionYears(sessionOrYear);
    startYear = parsed.startYear;
  }

  // Early return if session is already active to prevent recursive event and broadcast loops
  if (startYear === _activeAcademicYearStart) {
    return getAcademicSession(startYear);
  }

  _activeAcademicYearStart = startYear;

  if (typeof localStorage !== 'undefined') {
    try {
      localStorage.setItem(SESSION_STORAGE_KEY, String(startYear));
    } catch (_) {}
  }

  const sessionName = getAcademicSession(startYear);
  const detail = {
    startYear,
    sessionName,
    session: sessionName,
    toString() { return sessionName; },
    valueOf() { return sessionName; }
  };

  _sessionSubscribers.forEach((cb) => {
    try {
      cb(detail, sessionName);
    } catch (e) {
      console.warn('[AcademicSession] Subscriber callback error:', e);
    }
  });

  if (typeof window !== 'undefined') {
    try {
      window.dispatchEvent(new CustomEvent(SESSION_EVENT_NAME, {
        detail
      }));
    } catch (_) {}

    if (typeof BroadcastChannel !== 'undefined') {
      try {
        const channel = new BroadcastChannel('nacos_academic_session_sync');
        channel.postMessage({ startYear, sessionName });
        channel.close();
      } catch (_) {}
    }
  }

  return sessionName;
}

/**
 * Subscribe to active academic session changes across the app
 */
export function onAcademicSessionChange(callback) {
  if (typeof callback !== 'function') {
    return () => {};
  }
  _sessionSubscribers.add(callback);
  return () => {
    _sessionSubscribers.delete(callback);
  };
}

/**
 * Get currently active academic semester ('First Semester' or 'Second Semester')
 */
export function getActiveAcademicSemester() {
  return _activeAcademicSemester;
}

const _semesterSubscribers = new Set();

if (typeof window !== 'undefined') {
  window.addEventListener(SEMESTER_EVENT_NAME, (e) => {
    const sem = e?.detail?.semester || e?.detail;
    if (sem && sem !== _activeAcademicSemester) {
      _activeAcademicSemester = sem;
      _semesterSubscribers.forEach((cb) => {
        try { cb(sem); } catch (_) {}
      });
    }
  });

  if (typeof BroadcastChannel !== 'undefined') {
    try {
      const channel = new BroadcastChannel('nacos_academic_semester_sync');
      channel.onmessage = (event) => {
        const { semester } = event?.data || {};
        if (semester && semester !== _activeAcademicSemester) {
          _activeAcademicSemester = semester;
          if (typeof localStorage !== 'undefined') {
            try { localStorage.setItem(SEMESTER_STORAGE_KEY, semester); } catch (_) {}
          }
          _semesterSubscribers.forEach((cb) => {
            try { cb(semester); } catch (_) {}
          });
          window.dispatchEvent(new CustomEvent(SEMESTER_EVENT_NAME, { detail: { semester } }));
        }
      };
    } catch (_) {}
  }
}

/**
 * Set the active academic semester system-wide ('First Semester' or 'Second Semester')
 */
export function setActiveAcademicSemester(semester) {
  const clean = String(semester || '').trim();
  const validSemester = clean.toLowerCase().includes('second') ? 'Second Semester' : 'First Semester';

  // Early return if semester is already active to prevent recursive event and broadcast loops
  if (validSemester === _activeAcademicSemester) {
    return validSemester;
  }

  _activeAcademicSemester = validSemester;

  if (typeof localStorage !== 'undefined') {
    try {
      localStorage.setItem(SEMESTER_STORAGE_KEY, validSemester);
    } catch (_) {}
  }

  _semesterSubscribers.forEach((cb) => {
    try {
      cb(validSemester);
    } catch (e) {
      console.warn('[AcademicSemester] Subscriber callback error:', e);
    }
  });

  if (typeof window !== 'undefined') {
    try {
      window.dispatchEvent(new CustomEvent(SEMESTER_EVENT_NAME, { detail: { semester: validSemester } }));
    } catch (_) {}

    if (typeof BroadcastChannel !== 'undefined') {
      try {
        const channel = new BroadcastChannel('nacos_academic_semester_sync');
        channel.postMessage({ semester: validSemester });
        channel.close();
      } catch (_) {}
    }
  }

  return validSemester;
}

/**
 * Subscribe to active academic semester changes across the app
 */
export function onAcademicSemesterChange(callback) {
  if (typeof callback !== 'function') return () => {};
  _semesterSubscribers.add(callback);
  return () => {
    _semesterSubscribers.delete(callback);
  };
}

/**
 * Legacy FUTO Registration Number Year-Code Mapping (Retained only for legacy reference)
 */
export const FUTO_YEAR_CODES = {
  2020: '10',
  2021: '12',
  2022: '12',
  2023: '13',
  2024: '14',
  2025: '15',
  2026: '16',
};

/**
 * Validate registration number presence.
 * Format-based validation has been completely removed in favor of authoritative
 * database record lookup. Registration numbers are treated as database identifiers.
 */
export function validateRegistrationNumberFormat(regNumber) {
  if (!regNumber || typeof regNumber !== 'string') {
    return { valid: false, error: 'Registration number is required.' };
  }

  const cleaned = regNumber.trim();
  if (!cleaned) {
    return { valid: false, error: 'Registration number is required.' };
  }

  return { valid: true, regNumber: cleaned };
}

/**
 * Safely extracts 4-digit admission year from a registration number or record.
 * Only uses the first 4 characters IF they are digits representing a valid admission year (1980 to current + 10).
 * Does NOT re-introduce restrictive patterns, length requirements, or suffix rules.
 */
export function parseAdmissionYear(identifier, currentYearStart = getActiveAcademicYearStart()) {
  if (identifier === null || identifier === undefined) {
    return { valid: false, error: 'Registration number or identifier cannot be empty.' };
  }

  // If already a numeric year
  if (typeof identifier === 'number' && identifier >= 1980 && identifier <= currentYearStart + 10) {
    return { valid: true, admissionYear: identifier };
  }

  const cleaned = String(identifier).trim();
  if (!cleaned) {
    return { valid: false, error: 'Registration number or identifier cannot be empty.' };
  }

  // Soft extraction: does the identifier begin with a 4-digit year?
  const match = cleaned.match(/^(\d{4})/);
  if (match) {
    const year = parseInt(match[1], 10);
    if (year >= 1980 && year <= currentYearStart + 10) {
      return { valid: true, admissionYear: year };
    }
  }

  // Also check if there is a 4-digit year embedded in the registration number (e.g. FUTO/2024/..., 2024/..., 2024-...)
  const embeddedMatch = cleaned.match(/(?:^|[\/\-_A-Za-z\s])(19\d{2}|20\d{2})(?:[\/\-_A-Za-z\s]|$)/);
  if (embeddedMatch) {
    const year = parseInt(embeddedMatch[1], 10);
    if (year >= 1980 && year <= currentYearStart + 10) {
      return { valid: true, admissionYear: year };
    }
  }

  return { 
    valid: false, 
    error: 'Admission year could not be inferred from registration number. Please use the database student record.' 
  };
}

/**
 * Convenient extraction of 4-digit admission year or null
 */
export function extractEntryYearFromRegNumber(regNumber) {
  const res = parseAdmissionYear(regNumber);
  return res.valid ? res.admissionYear : null;
}

/**
 * Calculate expected graduation year
 * Formula: expected_graduation_year = admission_year + programme_duration
 */
export function calculateExpectedGraduation(admissionYear, programmeDuration = DEFAULT_PROGRAMME_DURATION) {
  const duration = parseInt(programmeDuration, 10) || DEFAULT_PROGRAMME_DURATION;
  const year = parseInt(admissionYear, 10);
  if (isNaN(year)) return null;
  return year + duration;
}

/**
 * Authoritative Central Academic Progression Engine
 * 
 * Scalably computes dynamic academic level, graduation status, expected graduation year,
 * and Class of from a student's entry year and the active academic session.
 * 
 * Core Formula:
 *   currentLevel = currentAcademicYearStart - entryYear + 1
 * 
 * Levels:
 *   1 -> 100 Level
 *   2 -> 200 Level
 *   3 -> 300 Level
 *   4 -> 400 Level
 *   5 -> 500 Level
 *   > programmeDuration -> Graduated
 * 
 * Accepts either:
 *   - A numeric admission year or registration string
 *   - An object representing a student profile or registry row:
 *     { regNumber, registration_number, admission_year, admissionYear, programme_duration, programmeDuration, is_graduated, ... }
 * 
 * @param {string|number|object} input - Student record or identifier
 * @param {object} [options] - Optional overrides: { currentYearStart, programmeDuration, isGraduatedOverride }
 * @returns {object} Comprehensive progression details
 */
export function calculateAcademicProgression(input, options = {}) {
  let resolvedYearStart = null;
  if (typeof options === 'string') {
    resolvedYearStart = parseSessionYears(options).startYear;
  } else if (typeof options === 'number') {
    resolvedYearStart = options;
  } else if (options && typeof options === 'object') {
    if (options.currentYearStart != null) resolvedYearStart = options.currentYearStart;
    else if (options.academicYearStart != null) resolvedYearStart = options.academicYearStart;
    else if (options.targetSessionStartYear != null) resolvedYearStart = options.targetSessionStartYear;
    else if (options.academicSession != null) resolvedYearStart = parseSessionYears(options.academicSession).startYear;
    else if (options.session != null) resolvedYearStart = parseSessionYears(options.session).startYear;
  }

  const currentYearStart = parseInt(
    resolvedYearStart ?? getActiveAcademicYearStart(),
    10
  ) || DEFAULT_ACADEMIC_YEAR_START;

  const sessionName = getAcademicSession(currentYearStart);

  let rawAdmissionYear = null;
  let regNo = '';
  let duration = DEFAULT_PROGRAMME_DURATION;
  let isGraduatedOverride = false;

  if (typeof input === 'number') {
    rawAdmissionYear = input;
  } else if (typeof input === 'string') {
    regNo = input.trim();
    const parsed = parseAdmissionYear(regNo, currentYearStart);
    if (parsed.valid) {
      rawAdmissionYear = parsed.admissionYear;
    }
  } else if (input && typeof input === 'object') {
    regNo = String(
      input.registration_number || 
      input.registrationNumber || 
      input.matric_number || 
      input.matricNumber || 
      input.matric || 
      input.regNo || 
      input.reg_no || 
      input.studentId || 
      input.student_id || 
      ''
    ).trim();

    duration = parseInt(
      input.programme_duration || 
      input.programmeDuration || 
      input.duration || 
      options.programmeDuration || 
      DEFAULT_PROGRAMME_DURATION,
      10
    );

    if (isNaN(duration) || duration <= 0) {
      duration = DEFAULT_PROGRAMME_DURATION;
    }

    // 1. Authoritative matriculation year from registration number (FUTO intake encoding)
    if (regNo) {
      const parsed = parseAdmissionYear(regNo, currentYearStart);
      if (parsed.valid && parsed.admissionYear) {
        rawAdmissionYear = parsed.admissionYear;
      }
    }

    // 2. Explicit admission_year fields on record if not already parsed
    if (!rawAdmissionYear || isNaN(rawAdmissionYear)) {
      if (input.admission_year !== undefined && input.admission_year !== null && input.admission_year !== '') {
        rawAdmissionYear = parseInt(input.admission_year, 10);
      } else if (input.admissionYear !== undefined && input.admissionYear !== null && input.admissionYear !== '') {
        rawAdmissionYear = parseInt(input.admissionYear, 10);
      } else if (input.entry_year !== undefined && input.entry_year !== null && input.entry_year !== '') {
        rawAdmissionYear = parseInt(input.entry_year, 10);
      } else if (input.entryYear !== undefined && input.entryYear !== null && input.entryYear !== '') {
        rawAdmissionYear = parseInt(input.entryYear, 10);
      }
    }

    // In case record has no explicit admission year and regNo lacks 4 digits,
    // safely derive entry year from historical level if available
    if (!rawAdmissionYear || isNaN(rawAdmissionYear)) {
      const lvlMatch = String(input.level || input.current_level || '').match(/(\d{3})/);
      if (lvlMatch) {
        const numLvl = parseInt(lvlMatch[1], 10);
        if (numLvl >= 100 && numLvl <= 600) {
          rawAdmissionYear = currentYearStart - (numLvl / 100) + 1;
        }
      }
    }

    // Only use historical is_graduated flag if admission year could NOT be derived
    if (!rawAdmissionYear || isNaN(rawAdmissionYear)) {
      if (
        input.is_graduated === true || 
        input.isGraduated === true || 
        input.status === 'graduated' || 
        input.level === 'Graduated' ||
        input.current_level === 'Graduated'
      ) {
        isGraduatedOverride = true;
      }
    }
  }

  if (options.isGraduatedOverride !== undefined) {
    isGraduatedOverride = Boolean(options.isGraduatedOverride);
  }

  if (options.programmeDuration) {
    const optDuration = parseInt(options.programmeDuration, 10);
    if (!isNaN(optDuration) && optDuration > 0) duration = optDuration;
  }

  // Handle Edge Case: Missing or Unparseable Admission Year
  if (!rawAdmissionYear || isNaN(rawAdmissionYear) || rawAdmissionYear < 1980) {
    return {
      valid: false,
      admissionYear: null,
      currentYearStart,
      academicSession: sessionName,
      numericLevel: null,
      levelNumber: null,
      level: 'Level unavailable',
      levelString: 'Level unavailable',
      levelDisplay: 'Level unavailable',
      isGraduated: false,
      status: 'Level unavailable',
      expectedGraduationYear: null,
      classOf: null,
      classOfDisplay: 'Class of N/A',
      programmeDuration: duration,
      reason: 'Valid admission year could not be derived from registration number or student record.'
    };
  }

  const admissionYear = rawAdmissionYear;
  const expectedGraduationYear = admissionYear + duration;
  const classOf = expectedGraduationYear;
  const classOfDisplay = `Class of ${classOf}`;

  // Edge Case: Admission year is in the future relative to current session start
  if (admissionYear > currentYearStart) {
    return {
      valid: true,
      admissionYear,
      currentYearStart,
      academicSession: sessionName,
      numericLevel: 1,
      levelNumber: 1,
      level: '100 Level',
      levelString: '100 Level (Upcoming Cohort)',
      levelDisplay: '100 Level',
      isGraduated: false,
      status: 'Admitted',
      expectedGraduationYear,
      classOf,
      classOfDisplay,
      programmeDuration: duration,
      reason: 'Admitted for future academic session.'
    };
  }

  // Standard progressive formula
  const numericLevel = currentYearStart - admissionYear + 1;

  // Has reached or passed graduation point
  if (isGraduatedOverride || numericLevel > duration) {
    const classYearString = `Graduated, Class of ${classOf}`;
    return {
      valid: true,
      admissionYear,
      currentYearStart,
      academicSession: sessionName,
      numericLevel,
      levelNumber: numericLevel,
      level: classYearString,
      levelString: classYearString,
      levelDisplay: classYearString,
      isGraduated: true,
      status: 'Graduated',
      expectedGraduationYear,
      classOf,
      classOfDisplay,
      programmeDuration: duration
    };
  }

  // Active student in study
  const levelString = `${numericLevel * 100} Level`;
  return {
    valid: true,
    admissionYear,
    currentYearStart,
    academicSession: sessionName,
    numericLevel,
    levelNumber: numericLevel,
    level: levelString,
    levelString,
    levelDisplay: levelString,
    isGraduated: false,
    status: 'Active',
    expectedGraduationYear,
    classOf,
    classOfDisplay,
    programmeDuration: duration
  };
}

/**
 * Backwards compatible helper for calculateCurrentLevel
 * Returns standard { numericLevel, levelString, isGraduated, status, classOf, classOfDisplay, expectedGraduationYear }
 */
export function calculateCurrentLevel(
  admissionYear, 
  currentYearStart = getActiveAcademicYearStart(), 
  programmeDuration = DEFAULT_PROGRAMME_DURATION
) {
  return calculateAcademicProgression(admissionYear, { currentYearStart, programmeDuration });
}

/**
 * Generates an institutional progression matrix preview for any given target academic session.
 * Used by administrators in the portal dashboard to review cohort impacts before switching the active session.
 * 
 * @param {number} targetSessionStartYear - e.g. 2027
 * @param {number[]} [cohorts] - Array of admission years to inspect (defaults to 2020 through targetSessionStartYear)
 * @param {number} [programmeDuration=5]
 * @returns {Array<{ cohort: number, levelString: string, numericLevel: number, isGraduated: boolean, classOf: number, status: string }>}
 */
export function previewProgression(
  targetSessionStartYear, 
  cohorts = null, 
  programmeDuration = DEFAULT_PROGRAMME_DURATION
) {
  const targetYear = parseInt(targetSessionStartYear, 10) || DEFAULT_ACADEMIC_YEAR_START;
  const cohortsToInspect = Array.isArray(cohorts) && cohorts.length > 0
    ? cohorts
    : [
        targetYear - 6,
        targetYear - 5,
        targetYear - 4,
        targetYear - 3,
        targetYear - 2,
        targetYear - 1,
        targetYear
      ];

  return cohortsToInspect.map(cohort => {
    const res = calculateAcademicProgression(cohort, {
      currentYearStart: targetYear,
      programmeDuration
    });
    return {
      cohort,
      session: getAcademicSession(targetYear),
      levelString: res.levelString,
      numericLevel: res.numericLevel,
      isGraduated: res.isGraduated,
      classOf: res.classOf,
      classOfDisplay: res.classOfDisplay,
      status: res.status
    };
  });
}

/**
 * Generate all applicable levels and their corresponding academic sessions
 * for a student from their entry year through their current calculated level.
 * 
 * E.g. A student admitted in 2024 with current active session 2026/2027 (300L) gets:
 * [
 *   { levelNumber: 1, level: '100', levelString: '100 Level', session: '2024/2025', startYear: 2024, isCurrent: false },
 *   { levelNumber: 2, level: '200', levelString: '200 Level', session: '2025/2026', startYear: 2025, isCurrent: false },
 *   { levelNumber: 3, level: '300', levelString: '300 Level', session: '2026/2027', startYear: 2026, isCurrent: true }
 * ]
 */
export function getStudentApplicableLevelSessions(student, currentYearStart = getActiveAcademicYearStart()) {
  const progression = calculateAcademicProgression(student, currentYearStart);
  const admissionYear = progression.admissionYear || extractEntryYearFromRegNumber(student?.registration_number || student?.matricNumber || student?.matric) || 2024;
  const entryLevelRaw = student?.entry_level || student?.entryLevel || student?.admission_level || 100;
  const startLevelNum = Math.max(1, Math.floor(parseInt(entryLevelRaw, 10) / 100) || 1);
  const maxLevelNum = Math.min(5, Math.max(startLevelNum, progression.numericLevel || startLevelNum));
  const items = [];
  for (let i = startLevelNum; i <= maxLevelNum; i++) {
    const startYear = admissionYear + (i - startLevelNum);
    const sessionName = getAcademicSession(startYear);
    const lvlNum = i * 100;
    const lvlString = `${lvlNum} Level`;
    items.push({
      levelNumber: i,
      numericLevel: lvlNum,
      levelCode: `${lvlNum}`,
      level: lvlString,
      levelString: lvlString,
      session: sessionName,
      academicSession: sessionName,
      startYear,
      isCurrent: !progression.isGraduated && (i === maxLevelNum)
    });
  }
  return items;
}

/**
 * Authoritative Cohort Course Progression & Eligibility Resolver
 * 
 * Determines the exact list of academic records ({ level, academicSession, semester })
 * that a student is eligible to see in the Registered Courses page, strictly adhering
 * to academic progression rules:
 * - A student sees only their reached levels and completed semesters, plus their current level and semester.
 * - Future semesters and levels that the student has not yet reached are never displayed.
 * - Historical course records remain permanently bound to their original academic sessions.
 * 
 * @param {object|string|number} student - Student profile or registration identifier
 * @param {object} [options] - Optional overrides: { currentYearStart, currentSemester, programmeDuration }
 * @returns {Array<{ level: string, levelString: string, levelNumber: number, numericLevel: number, academicSession: string, session: string, semester: string, isCurrent: boolean, isCompleted: boolean }>}
 */
export function getEligibleAcademicRecords(student, options = {}) {
  const resolvedYearStart = options.currentYearStart 
    ? (typeof options.currentYearStart === 'string' ? parseSessionYears(options.currentYearStart).startYear : options.currentYearStart)
    : getActiveAcademicYearStart();
  
  const progression = calculateAcademicProgression(student, { currentYearStart: resolvedYearStart });
  
  // Extract admission year
  const admissionYear = progression.admissionYear || extractEntryYearFromRegNumber(student?.registration_number || student?.matricNumber || student?.matric) || resolvedYearStart;
  
  // Direct entry support (e.g. 200 Level entry)
  const entryLevelRaw = student?.entry_level || student?.entryLevel || student?.admission_level || 100;
  const startLevelNum = Math.max(1, Math.floor(parseInt(entryLevelRaw, 10) / 100) || 1);
  
  // Current student level number (1 to 5)
  const isGraduated = progression.isGraduated === true;
  const currentLevelNum = isGraduated 
    ? 5 
    : Math.min(5, Math.max(startLevelNum, progression.numericLevel || startLevelNum));

  // Global active semester configuration
  const globalActiveSemester = options.currentSemester || getActiveAcademicSemester();
  const isGlobalSecondSemester = String(globalActiveSemester).toLowerCase().includes('second');

  // Individual student semester override or progression tracking
  let studentSemesterProgression = null;
  if (student && typeof student === 'object') {
    const rawSem = student.current_semester || student.semester || student.active_semester || student.semester_progression;
    if (rawSem) {
      studentSemesterProgression = String(rawSem).toLowerCase().includes('second') ? 'Second Semester' : 'First Semester';
    }
  }

  // A student on current level can reach Second Semester IF BOTH:
  // 1. The global active semester is Second Semester (or student is graduated)
  // 2. The student's individual record is NOT explicitly restricted/locked to First Semester
  const isSecondSemesterActiveForStudent = isGraduated || (
    isGlobalSecondSemester && studentSemesterProgression !== 'First Semester'
  );

  const eligibleRecords = [];

  for (let i = startLevelNum; i <= currentLevelNum; i++) {
    const startYear = admissionYear + (i - startLevelNum);
    const sessionName = getAcademicSession(startYear);
    const lvlNum = i * 100;
    const lvlString = `${lvlNum} Level`;
    const isCurrentLevel = (i === currentLevelNum) && !isGraduated;

    // 1. First Semester
    // Eligible for all reached levels (previous completed levels AND current active level)
    const isFirstSemCurrent = isCurrentLevel && !isSecondSemesterActiveForStudent;
    eligibleRecords.push({
      key: `${lvlString}__${sessionName}__First Semester`,
      level: lvlString,
      levelString: lvlString,
      levelNumber: i,
      numericLevel: lvlNum,
      academicSession: sessionName,
      session: sessionName,
      semester: 'First Semester',
      isCurrent: isFirstSemCurrent,
      isCompleted: !isFirstSemCurrent
    });

    // 2. Second Semester
    // - For historical completed levels (i < currentLevelNum) or graduated students: ALWAYS eligible!
    // - For current active level (i === currentLevelNum): eligible ONLY IF:
    //   global semester is Second Semester AND student's progression permits it!
    // - Future semesters are NOT included.
    const isSecondSemEligible = (i < currentLevelNum) || isGraduated || isSecondSemesterActiveForStudent;

    if (isSecondSemEligible) {
      const isSecondSemCurrent = isCurrentLevel && isSecondSemesterActiveForStudent;
      eligibleRecords.push({
        key: `${lvlString}__${sessionName}__Second Semester`,
        level: lvlString,
        levelString: lvlString,
        levelNumber: i,
        numericLevel: lvlNum,
        academicSession: sessionName,
        session: sessionName,
        semester: 'Second Semester',
        isCurrent: isSecondSemCurrent,
        isCompleted: !isSecondSemCurrent
      });
    }
  }

  return eligibleRecords;
}

