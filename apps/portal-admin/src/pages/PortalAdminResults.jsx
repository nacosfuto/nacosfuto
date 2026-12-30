import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import PortalAdminLayout from '../components/PortalAdminLayout';
import {
  Award,
  Search,
  Upload,
  Plus,
  Filter,
  Edit3,
  Trash2,
  CheckCircle2,
  X,
  Download,
  AlertCircle,
  Lock,
  BookOpen,
  GraduationCap,
  ArrowLeft,
  ChevronRight,
  User,
  Mail,
  Phone,
  Building2,
  Calendar,
  Loader
} from 'lucide-react';
import {
  adminFetchResultsCatalog,
  adminSaveSingleResult,
  adminUploadResultsBatch,
  adminDeleteResult,
  calculateFutoGrade,
  fetchCourses,
  adminGetAllStudents,
  adminGetAllVerifiedStudents
} from '@nacos/supabase';
import {
  calculateSemesterGPA,
  calculateCumulativeCGPA,
  getDegreeClass,
  letterGradeToPoint,
  SUPPORTED_LETTER_GRADES
} from '@nacos/config/grading';
import {
  calculateAcademicProgression,
  extractEntryYearFromRegNumber,
  getActiveAcademicSession
} from '@nacos/config/academic';
import { getPortalAdminSession, canAccessLevel } from '@nacos/auth';

function getDegreeClassBadgeStyle(degreeClass) {
  switch (degreeClass) {
    case 'First Class':
      return 'bg-emerald-100 text-emerald-800 border-emerald-200 dark:bg-emerald-950/70 dark:text-emerald-300 dark:border-emerald-800/60';
    case 'Second Class Upper':
      return 'bg-blue-100 text-blue-800 border-blue-200 dark:bg-blue-950/70 dark:text-blue-300 dark:border-blue-800/60';
    case 'Second Class Lower':
      return 'bg-cyan-100 text-cyan-800 border-cyan-200 dark:bg-cyan-950/70 dark:text-cyan-300 dark:border-cyan-800/60';
    case 'Third Class':
      return 'bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-950/70 dark:text-amber-300 dark:border-amber-800/60';
    case 'Pass':
      return 'bg-purple-100 text-purple-800 border-purple-200 dark:bg-purple-950/70 dark:text-purple-300 dark:border-purple-800/60';
    case 'Fail':
      return 'bg-red-100 text-red-800 border-red-200 dark:bg-red-950/70 dark:text-red-300 dark:border-red-800/60';
    default:
      return 'bg-gray-100 text-gray-600 border-gray-200 dark:bg-white/5 dark:text-gray-400 dark:border-white/10';
  }
}

function getGradeBadgeStyle(grade) {
  switch (grade) {
    case 'A':
      return 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300';
    case 'B':
      return 'bg-blue-100 dark:bg-blue-950/60 text-blue-800 dark:text-blue-300';
    case 'C':
      return 'bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300';
    case 'D':
      return 'bg-purple-100 dark:bg-purple-950/60 text-purple-800 dark:text-purple-300';
    case 'E':
      return 'bg-orange-100 dark:bg-orange-950/60 text-orange-800 dark:text-orange-300';
    default:
      return 'bg-red-100 dark:bg-red-950/60 text-red-800 dark:text-red-300';
  }
}

function deriveNumericLevelFromProfileOrReg(profile, regNo, fallbackResults = []) {
  const activeSess = getActiveAcademicSession();
  if (profile) {
    const prog = calculateAcademicProgression(profile, activeSess);
    if (prog?.valid) {
      if (prog.isGraduated) {
        return { numericLevel: 500, levelLabel: 'Graduated', isGraduated: true, admissionYear: prog.admissionYear };
      }
      if (prog.numericLevel) {
        const num = Math.min(500, Math.max(100, prog.numericLevel * 100));
        return { numericLevel: num, levelLabel: `${num} Level`, isGraduated: false, admissionYear: prog.admissionYear };
      }
    }
    const rawProfileLvl = String(profile.level || profile.current_level || '');
    const match = rawProfileLvl.match(/(\d{3})/);
    if (match) {
      const num = parseInt(match[1], 10);
      return { numericLevel: num, levelLabel: `${num} Level`, isGraduated: false, admissionYear: profile.admission_year || null };
    }
  }

  const entryYear = extractEntryYearFromRegNumber(regNo);
  if (entryYear) {
    const prog = calculateAcademicProgression({ admission_year: entryYear, registration_number: regNo }, activeSess);
    if (prog?.valid) {
      if (prog.isGraduated) {
        return { numericLevel: 500, levelLabel: 'Graduated', isGraduated: true, admissionYear: entryYear };
      }
      if (prog.numericLevel) {
        const num = Math.min(500, Math.max(100, prog.numericLevel * 100));
        return { numericLevel: num, levelLabel: `${num} Level`, isGraduated: false, admissionYear: entryYear };
      }
    }
  }

  if (fallbackResults.length > 0) {
    const maxLvl = Math.max(...fallbackResults.map((r) => Number(r.level) || 100));
    const clamped = Math.min(500, Math.max(100, Math.round(maxLvl / 100) * 100));
    return { numericLevel: clamped, levelLabel: `${clamped} Level`, isGraduated: false, admissionYear: null };
  }

  return { numericLevel: 100, levelLabel: '100 Level', isGraduated: false, admissionYear: null };
}

export default function PortalAdminResults() {
  const navigate = useNavigate();
  const { matric: matricParam } = useParams();
  const [results, setResults] = useState([]);
  const [courses, setCourses] = useState([]);
  const [studentProfiles, setStudentProfiles] = useState([]);
  const [verifiedRoster, setVerifiedRoster] = useState([]);
  const [isLoading, setIsLoading] = useState(true);

  // Directory filters
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedLevel, setSelectedLevel] = useState('All');
  const [selectedDegreeClass, setSelectedDegreeClass] = useState('All');
  const [studentScope, setStudentScope] = useState('graded'); // 'graded' | 'all'

  // URL-derived Student Drill-down State (decoded matric_number string or null)
  const selectedStudentMatric = useMemo(() => {
    if (!matricParam) return null;
    try {
      return decodeURIComponent(matricParam).trim().toUpperCase();
    } catch {
      return String(matricParam).trim().toUpperCase();
    }
  }, [matricParam]);
  const [detailLevelFilter, setDetailLevelFilter] = useState('All');
  const [detailSemesterFilter, setDetailSemesterFilter] = useState('All');
  const [detailSearchQuery, setDetailSearchQuery] = useState('');

  useEffect(() => {
    setDetailLevelFilter('All');
    setDetailSemesterFilter('All');
    setDetailSearchQuery('');
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [selectedStudentMatric]);

  const [toastMessage, setToastMessage] = useState(null);

  // Admin session & level scoping
  const [adminSession, setAdminSession] = useState(null);

  // Modals
  const [isManualModalOpen, setIsManualModalOpen] = useState(false);
  const [isCsvModalOpen, setIsCsvModalOpen] = useState(false);
  const [editingResult, setEditingResult] = useState(null);
  const [deleteConfirmResult, setDeleteConfirmResult] = useState(null);
  const [isSaving, setIsSaving] = useState(false);

  // Manual Form State
  const [formData, setFormData] = useState({
    matric_number: '',
    student_name: '',
    course_code: '',
    course_title: '',
    units: 3,
    level: 100,
    semester: '1st Semester',
    session: getActiveAcademicSession() || '2026/2027',
    entry_mode: 'score', // 'score' | 'grade'
    test: 25,
    exam: 50,
    grade: 'A'
  });

  // CSV Upload State
  const fileInputRef = useRef(null);
  const inFlightLoadRef = useRef(false);
  const [csvFileName, setCsvFileName] = useState('');
  const [csvParsedRecords, setCsvParsedRecords] = useState([]);
  const [csvParseError, setCsvParseError] = useState('');
  const [isUploadingCsv, setIsUploadingCsv] = useState(false);

  useEffect(() => {
    const session = getPortalAdminSession();
    setAdminSession(session);
    if (session?.assigned_level && session.assigned_level !== 'all') {
      const clean = session.assigned_level.replace(/[^0-9]/g, '');
      setSelectedLevel(`${clean}L`);
      setFormData((prev) => ({ ...prev, level: parseInt(clean, 10) || 100 }));
    }
  }, []);

  const loadData = async ({ silent = false } = {}) => {
    if (inFlightLoadRef.current) return;
    inFlightLoadRef.current = true;
    if (!silent) setIsLoading(true);
    try {
      const [resData, courseData, accountsRes, rosterRes] = await Promise.all([
        adminFetchResultsCatalog(),
        fetchCourses(),
        adminGetAllStudents().catch(() => []),
        adminGetAllVerifiedStudents().catch(() => [])
      ]);
      if (Array.isArray(resData?.data)) setResults(resData.data);
      if (Array.isArray(courseData?.data)) setCourses(courseData.data);

      const parsedAccounts = Array.isArray(accountsRes)
        ? accountsRes
        : accountsRes?.students || accountsRes?.data || [];
      setStudentProfiles(parsedAccounts);

      const parsedRoster = Array.isArray(rosterRes)
        ? rosterRes
        : rosterRes?.students || rosterRes?.data || [];
      setVerifiedRoster(parsedRoster);
    } catch (e) {
      console.error('Error fetching results catalog:', e);
    } finally {
      inFlightLoadRef.current = false;
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData({ silent: false });

    const handleUpdate = () => loadData({ silent: true });
    window.addEventListener('nacos_results_updated', handleUpdate);
    return () => window.removeEventListener('nacos_results_updated', handleUpdate);
  }, []);

  const showToast = (text, type = 'success') => {
    setToastMessage({ text, type });
    setTimeout(() => setToastMessage(null), 3500);
  };

  const isLevelRestricted = Boolean(
    adminSession?.assigned_level &&
      adminSession.assigned_level !== 'all' &&
      !adminSession.is_super_admin
  );

  const levelOptions = useMemo(() => {
    if (isLevelRestricted) {
      const clean = adminSession.assigned_level.replace(/[^0-9]/g, '');
      return [`${clean}L`];
    }
    return ['All', '100L', '200L', '300L', '400L', '500L'];
  }, [isLevelRestricted, adminSession]);

  // Lookup map of student profiles by uppercase registration/matric number
  const studentDirectoryMap = useMemo(() => {
    const map = new Map();

    const registerProfile = (p, isRegisteredAccount = false) => {
      if (!p) return;
      const reg = String(p.registration_number || p.matric_number || p.matricNumber || '').trim().toUpperCase();
      if (!reg) return;
      const fullName =
        p.full_name ||
        [p.surname, p.first_name, p.middle_name || p.last_name].filter(Boolean).join(' ').trim() ||
        '';
      const existing = map.get(reg) || {};
      map.set(reg, {
        ...existing,
        ...p,
        registration_number: reg,
        full_name: fullName || existing.full_name || '',
        email: p.email || existing.email || '',
        phone_number: p.phone_number || existing.phone_number || '',
        programme: p.programme || existing.programme || 'B.Tech Computer Science',
        department: p.department || existing.department || 'Computer Science',
        faculty: p.faculty || existing.faculty || 'School of Information & Communication Tech (SICT)',
        admission_year: p.admission_year || existing.admission_year || extractEntryYearFromRegNumber(reg) || null,
        isRegisteredAccount: isRegisteredAccount || Boolean(existing.isRegisteredAccount)
      });
    };

    verifiedRoster.forEach((v) => registerProfile(v, Boolean(v.is_registered || v.has_registered)));
    studentProfiles.forEach((p) => registerProfile(p, true));

    return map;
  }, [studentProfiles, verifiedRoster]);

  // Aggregate results per individual student with authoritative CGPA, Degree Classification, and Level
  const allAggregatedStudents = useMemo(() => {
    const byMatric = new Map();

    // 1. Group all recorded results by student matric/reg number
    results.forEach((r) => {
      const reg = String(r.matric_number || r.registration_number || '').trim().toUpperCase();
      if (!reg) return;
      if (!byMatric.has(reg)) {
        byMatric.set(reg, []);
      }
      byMatric.get(reg).push(r);
    });

    // 2. Optionally include registered student accounts if admin toggles "All Registered Students"
    if (studentScope === 'all') {
      studentDirectoryMap.forEach((prof, reg) => {
        if (prof.isRegisteredAccount && !byMatric.has(reg)) {
          byMatric.set(reg, []);
        }
      });
    }

    const summaries = [];

    byMatric.forEach((studentResults, reg) => {
      const profile = studentDirectoryMap.get(reg) || null;
      const latestResultWithName = studentResults.find(
        (r) => r.student_name && !['Student', 'Department Student'].includes(r.student_name.trim())
      );
      const displayName =
        profile?.full_name ||
        latestResultWithName?.student_name ||
        studentResults[0]?.student_name ||
        'Student Member';

      const levelInfo = deriveNumericLevelFromProfileOrReg(profile, reg, studentResults);

      // Respect level-scoped coordinator permissions
      if (!canAccessLevel(adminSession, levelInfo.numericLevel)) {
        const hasAccessibleCourseResult = studentResults.some((r) => canAccessLevel(adminSession, r.level));
        if (!hasAccessibleCourseResult) return;
      }

      // Deduplicate same course + level + semester + session if needed, keeping latest entry
      const uniqueCoursesMap = new Map();
      studentResults.forEach((r) => {
        const key = r.id || `${r.course_code}__${r.level}__${r.semester}__${r.session}`;
        if (!uniqueCoursesMap.has(key)) {
          uniqueCoursesMap.set(key, r);
        }
      });
      const cleanResults = Array.from(uniqueCoursesMap.values());

      const cgpaSummary = calculateCumulativeCGPA(cleanResults);
      const passedCount = cleanResults.filter((r) => r.grade !== 'F').length;
      const carryOverCount = cleanResults.filter((r) => r.grade === 'F').length;

      summaries.push({
        matric_number: reg,
        student_name: displayName,
        numericLevel: levelInfo.numericLevel,
        levelLabel: levelInfo.levelLabel,
        isGraduated: levelInfo.isGraduated,
        admissionYear: levelInfo.admissionYear,
        programme: profile?.programme || 'B.Tech Computer Science',
        department: profile?.department || 'Computer Science',
        email: profile?.email || '',
        phone_number: profile?.phone_number || '',
        cgpa: cgpaSummary.cgpa,
        formattedCgpa: cgpaSummary.cgpa !== null ? cgpaSummary.cgpa.toFixed(2) : '—',
        degreeClass: cgpaSummary.cgpa !== null ? getDegreeClass(cgpaSummary.cgpa) : 'No Grades Yet',
        totalCourses: cleanResults.length,
        totalUnits: cgpaSummary.totalGradedUnits,
        totalQualityPoints: cgpaSummary.totalQualityPoints,
        passedCount,
        carryOverCount,
        results: cleanResults
      });
    });

    // Sort: graded students by highest CGPA / name, or alphabetically
    summaries.sort((a, b) => {
      if (a.totalCourses > 0 && b.totalCourses === 0) return -1;
      if (a.totalCourses === 0 && b.totalCourses > 0) return 1;
      if ((b.cgpa ?? -1) !== (a.cgpa ?? -1)) return (b.cgpa ?? -1) - (a.cgpa ?? -1);
      return a.student_name.localeCompare(b.student_name);
    });

    return summaries;
  }, [results, studentDirectoryMap, studentScope, adminSession]);

  // Filtered students in directory view
  const filteredStudents = useMemo(() => {
    return allAggregatedStudents.filter((st) => {
      if (selectedLevel !== 'All') {
        const targetLvl = parseInt(selectedLevel.replace('L', ''), 10);
        if (st.numericLevel !== targetLvl) return false;
      }

      if (selectedDegreeClass !== 'All') {
        if (st.degreeClass !== selectedDegreeClass) return false;
      }

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const matchMatric = st.matric_number.toLowerCase().includes(q);
        const matchName = st.student_name.toLowerCase().includes(q);
        const matchClass = st.degreeClass.toLowerCase().includes(q);
        if (!matchMatric && !matchName && !matchClass) return false;
      }

      return true;
    });
  }, [allAggregatedStudents, selectedLevel, selectedDegreeClass, searchQuery]);

  // Active selected student object for drill-down view
  const selectedStudent = useMemo(() => {
    if (!selectedStudentMatric) return null;
    const found = allAggregatedStudents.find((s) => s.matric_number === selectedStudentMatric);
    if (found) return found;

    // If student had their last grade deleted while viewing their profile, keep view stable
    const profile = studentDirectoryMap.get(selectedStudentMatric);
    const levelInfo = deriveNumericLevelFromProfileOrReg(profile, selectedStudentMatric, []);
    return {
      matric_number: selectedStudentMatric,
      student_name: profile?.full_name || 'Student Member',
      numericLevel: levelInfo.numericLevel,
      levelLabel: levelInfo.levelLabel,
      isGraduated: levelInfo.isGraduated,
      admissionYear: levelInfo.admissionYear,
      programme: profile?.programme || 'B.Tech Computer Science',
      department: profile?.department || 'Computer Science',
      email: profile?.email || '',
      phone_number: profile?.phone_number || '',
      cgpa: null,
      formattedCgpa: '—',
      degreeClass: 'No Grades Yet',
      totalCourses: 0,
      totalUnits: 0,
      totalQualityPoints: 0,
      passedCount: 0,
      carryOverCount: 0,
      results: []
    };
  }, [selectedStudentMatric, allAggregatedStudents, studentDirectoryMap]);

  // Group selected student's results chronologically into Semester Result Grids
  const selectedStudentSemesterGroups = useMemo(() => {
    if (!selectedStudent) return [];

    const filtered = selectedStudent.results.filter((r) => {
      if (detailLevelFilter !== 'All') {
        const cleanLvl = parseInt(detailLevelFilter.replace('L', ''), 10);
        if (Number(r.level) !== cleanLvl) return false;
      }
      if (detailSemesterFilter !== 'All') {
        if (!String(r.semester || '').toLowerCase().includes(detailSemesterFilter.toLowerCase())) {
          return false;
        }
      }
      if (detailSearchQuery.trim()) {
        const q = detailSearchQuery.toLowerCase().trim();
        const mCode = (r.course_code || '').toLowerCase().includes(q);
        const mTitle = (r.course_title || '').toLowerCase().includes(q);
        if (!mCode && !mTitle) return false;
      }
      return true;
    });

    const groupsMap = new Map();
    filtered.forEach((r) => {
      const lvl = Number(r.level) || 100;
      const isSecond = String(r.semester || '').toLowerCase().includes('2nd') || String(r.semester || '').toLowerCase().includes('second');
      const semLabel = isSecond ? '2nd Semester' : '1st Semester';
      const semOrder = isSecond ? 2 : 1;
      const sess = r.session || '2026/2027';
      const groupKey = `${lvl}__${sess}__${semOrder}`;

      if (!groupsMap.has(groupKey)) {
        groupsMap.set(groupKey, {
          key: groupKey,
          level: lvl,
          session: sess,
          semester: semLabel,
          semOrder,
          courses: []
        });
      }
      groupsMap.get(groupKey).courses.push(r);
    });

    const groups = Array.from(groupsMap.values()).map((g) => {
      g.courses.sort((a, b) => (a.course_code || '').localeCompare(b.course_code || ''));
      const gpaSummary = calculateSemesterGPA(g.courses);
      return {
        ...g,
        gpa: gpaSummary.gpa,
        formattedGpa: gpaSummary.gpa !== null ? gpaSummary.gpa.toFixed(2) : '—',
        totalUnits: gpaSummary.totalGradedUnits,
        totalQualityPoints: gpaSummary.totalQualityPoints
      };
    });

    groups.sort((a, b) => {
      if (a.level !== b.level) return a.level - b.level;
      if (a.session !== b.session) return a.session.localeCompare(b.session);
      return a.semOrder - b.semOrder;
    });

    return groups;
  }, [selectedStudent, detailLevelFilter, detailSemesterFilter, detailSearchQuery]);

  // Top-level KPI metrics across directory
  const directoryMetrics = useMemo(() => {
    const graded = filteredStudents.filter((s) => s.cgpa !== null);
    const gradedCount = graded.length;
    const avgCgpa =
      gradedCount > 0
        ? (graded.reduce((sum, s) => sum + (s.cgpa || 0), 0) / gradedCount).toFixed(2)
        : '0.00';
    const firstClassCount = graded.filter((s) => s.degreeClass === 'First Class').length;
    const totalCourseEntries = filteredStudents.reduce((sum, s) => sum + s.totalCourses, 0);

    return {
      studentsCount: filteredStudents.length,
      gradedCount,
      avgCgpa,
      firstClassCount,
      totalCourseEntries
    };
  }, [filteredStudents]);

  // Available courses for manual form
  const courseOptions = useMemo(() => {
    return courses.filter((c) => {
      const cLvl = c.numericLevel || parseInt(String(c.level || '').replace(/\D/g, ''), 10) || 100;
      return canAccessLevel(adminSession, cLvl);
    });
  }, [courses, adminSession]);

  // Real-time grade preview for manual modal
  const liveGrade = useMemo(() => {
    if (formData.entry_mode === 'grade') {
      const cleanG = SUPPORTED_LETTER_GRADES.includes(formData.grade) ? formData.grade : 'A';
      const pt = letterGradeToPoint(cleanG) ?? 5.0;
      return {
        score: null,
        grade: cleanG,
        gp: Number((pt * (Number(formData.units) || 3)).toFixed(2))
      };
    }
    return calculateFutoGrade(formData.test, formData.exam, formData.units);
  }, [formData.entry_mode, formData.grade, formData.test, formData.exam, formData.units]);

  const handleOpenCreate = (prefillStudent = null) => {
    const targetStudent = prefillStudent || selectedStudent;
    const defaultLevel = targetStudent?.numericLevel
      ? targetStudent.numericLevel
      : isLevelRestricted
        ? parseInt(adminSession.assigned_level.replace(/[^0-9]/g, ''), 10) || 100
        : selectedLevel !== 'All'
          ? parseInt(selectedLevel.replace('L', ''), 10)
          : 100;

    const matchingLevelCourse =
      courseOptions.find((c) => {
        const cLvl = c.numericLevel || parseInt(String(c.level || '').replace(/\D/g, ''), 10) || 100;
        return cLvl === defaultLevel;
      }) || courseOptions[0];

    setEditingResult(null);
    setFormData({
      matric_number: targetStudent?.matric_number || '',
      student_name: targetStudent?.student_name && targetStudent.student_name !== 'Student Member' ? targetStudent.student_name : '',
      course_code: matchingLevelCourse?.code || 'CSC 101',
      course_title: matchingLevelCourse?.title || 'Introduction to Computer Science',
      units: matchingLevelCourse?.units || matchingLevelCourse?.credit_units || 3,
      level: defaultLevel,
      semester: matchingLevelCourse?.semester?.includes('Second') ? '2nd Semester' : '1st Semester',
      session: getActiveAcademicSession() || '2026/2027',
      entry_mode: 'score',
      test: 25,
      exam: 50,
      grade: 'A'
    });
    setIsManualModalOpen(true);
  };

  const handleOpenEdit = (res, studentContext = null) => {
    const isGradeOnly = res.entry_mode === 'grade' || (res.score == null && res.test == null && res.exam == null);
    setEditingResult(res);
    setFormData({
      id: res.id,
      matric_number: res.matric_number || studentContext?.matric_number || '',
      student_name: res.student_name || studentContext?.student_name || '',
      course_code: res.course_code || '',
      course_title: res.course_title || '',
      units: res.units || res.credit_units || 3,
      level: Number(res.level) || 100,
      semester: String(res.semester || '').includes('2nd') || String(res.semester || '').includes('Second') ? '2nd Semester' : '1st Semester',
      session: res.session || getActiveAcademicSession() || '2026/2027',
      entry_mode: isGradeOnly ? 'grade' : 'score',
      test: res.test ?? 25,
      exam: res.exam ?? 50,
      grade: res.grade || 'A'
    });
    setIsManualModalOpen(true);
  };

  const handleMatricInputChange = (rawVal) => {
    const cleanReg = rawVal.toUpperCase();
    const known = studentDirectoryMap.get(cleanReg.trim());
    if (known) {
      const lvlInfo = deriveNumericLevelFromProfileOrReg(known, cleanReg.trim(), []);
      setFormData((prev) => ({
        ...prev,
        matric_number: cleanReg,
        student_name: known.full_name || prev.student_name,
        level: isLevelRestricted ? prev.level : lvlInfo.numericLevel
      }));
    } else {
      setFormData((prev) => ({ ...prev, matric_number: cleanReg }));
    }
  };

  const handleSelectCourseInForm = (code) => {
    const found = courses.find((c) => c.code.toUpperCase() === code.toUpperCase());
    if (found) {
      const cleanLvl = found.numericLevel || parseInt(String(found.level || '').replace(/\D/g, ''), 10) || 100;
      setFormData((prev) => ({
        ...prev,
        course_code: found.code,
        course_title: found.title,
        units: found.units || found.credit_units || 3,
        level: isLevelRestricted ? prev.level : cleanLvl,
        semester: found.semester?.includes('Second') ? '2nd Semester' : '1st Semester'
      }));
    } else {
      setFormData((prev) => ({ ...prev, course_code: code }));
    }
  };

  const handleSaveManualResult = async (e) => {
    e.preventDefault();
    if (!formData.matric_number.trim() || !formData.course_code.trim()) {
      showToast('Please enter both student registration number and course code', 'error');
      return;
    }

    try {
      setIsSaving(true);
      await adminSaveSingleResult(formData);
      showToast(`Grade for ${formData.matric_number} (${formData.course_code}) saved successfully!`);
      setIsManualModalOpen(false);
      loadData({ silent: true });
    } catch (err) {
      showToast(err.message || 'Error saving result', 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteResult = async () => {
    if (!deleteConfirmResult) return;
    try {
      await adminDeleteResult(deleteConfirmResult.id);
      showToast('Result record deleted');
      setDeleteConfirmResult(null);
      loadData({ silent: true });
    } catch {
      showToast('Failed to delete record', 'error');
    }
  };

  // CSV File Parsing
  const handleCsvFileSelect = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setCsvFileName(file.name);
    setCsvParseError('');

    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        const text = evt.target?.result;
        if (typeof text !== 'string') throw new Error('Could not read file');

        const lines = text.split(/\r?\n/).filter((line) => line.trim().length > 0);
        if (lines.length < 2) throw new Error('CSV file is empty or missing data rows');

        const headers = lines[0].split(',').map((h) => h.trim().toLowerCase().replace(/["']/g, ''));
        const matricIdx = headers.findIndex((h) => h.includes('matric') || h.includes('reg'));
        const courseIdx = headers.findIndex((h) => h.includes('course') || h.includes('code'));
        const testIdx = headers.findIndex((h) => h.includes('test') || h.includes('ca'));
        const examIdx = headers.findIndex((h) => h.includes('exam'));
        const unitsIdx = headers.findIndex((h) => h.includes('unit'));
        const nameIdx = headers.findIndex((h) => h.includes('name'));
        const semIdx = headers.findIndex((h) => h.includes('sem'));
        const sessIdx = headers.findIndex((h) => h.includes('sess'));

        if (matricIdx === -1 || courseIdx === -1) {
          throw new Error('CSV must contain "matric_number" and "course_code" columns');
        }

        const parsed = [];
        for (let i = 1; i < lines.length; i++) {
          const cols = lines[i].split(',').map((c) => c.trim().replace(/["']/g, ''));
          if (cols.length < 2) continue;

          const matric = (cols[matricIdx] || '').toUpperCase();
          const code = (cols[courseIdx] || '').toUpperCase();
          if (!matric || !code) continue;

          const knownProfile = studentDirectoryMap.get(matric);
          const testVal = testIdx !== -1 ? parseFloat(cols[testIdx]) || 0 : 25;
          const examVal = examIdx !== -1 ? parseFloat(cols[examIdx]) || 0 : 50;
          const matchingCourse = courses.find((c) => c.code.toUpperCase() === code);
          const unitsVal =
            unitsIdx !== -1
              ? parseInt(cols[unitsIdx], 10) || 3
              : matchingCourse?.units || matchingCourse?.credit_units || 3;
          const nameVal = (nameIdx !== -1 ? cols[nameIdx] : '') || knownProfile?.full_name || 'Student';

          const lvl = matchingCourse
            ? matchingCourse.numericLevel || parseInt(String(matchingCourse.level || '').replace(/\D/g, ''), 10) || 100
            : isLevelRestricted
              ? parseInt(adminSession.assigned_level.replace(/[^0-9]/g, ''), 10) || 100
              : 100;

          if (!canAccessLevel(adminSession, lvl)) {
            continue;
          }

          const gradeCalc = calculateFutoGrade(testVal, examVal, unitsVal);
          const rawSem = semIdx !== -1 && cols[semIdx] ? cols[semIdx] : matchingCourse?.semester || '1st Semester';
          const resolvedSem =
            rawSem.toLowerCase().includes('2nd') || rawSem.toLowerCase().includes('second')
              ? '2nd Semester'
              : '1st Semester';
          const resolvedSess = (sessIdx !== -1 && cols[sessIdx]) || getActiveAcademicSession() || '2026/2027';

          parsed.push({
            matric_number: matric,
            student_name: nameVal,
            course_code: code,
            course_title: matchingCourse?.title || code,
            units: unitsVal,
            level: lvl,
            semester: resolvedSem,
            session: resolvedSess,
            test: gradeCalc.test,
            exam: gradeCalc.exam,
            score: gradeCalc.score,
            grade: gradeCalc.grade,
            gp: gradeCalc.gp,
            status: gradeCalc.status
          });
        }

        if (parsed.length === 0) {
          throw new Error('No valid records found for your authorized level');
        }

        setCsvParsedRecords(parsed);
      } catch (err) {
        setCsvParseError(err.message || 'Failed to parse CSV file');
        setCsvParsedRecords([]);
      }
    };
    reader.readAsText(file);
  };

  const handleConfirmBatchUpload = async () => {
    if (csvParsedRecords.length === 0) return;
    setIsUploadingCsv(true);
    try {
      const res = await adminUploadResultsBatch(csvParsedRecords);
      if (res.success) {
        showToast(`Successfully uploaded ${res.count} student grades!`);
        setIsCsvModalOpen(false);
        setCsvParsedRecords([]);
        setCsvFileName('');
        loadData({ silent: true });
      } else {
        showToast(res.error || 'Upload failed', 'error');
      }
    } catch (e) {
      showToast(e.message || 'Error processing batch upload', 'error');
    } finally {
      setIsUploadingCsv(false);
    }
  };

  const handleDownloadCsvTemplate = () => {
    const activeSess = getActiveAcademicSession() || '2026/2027';
    const headers = 'matric_number,student_name,course_code,units,test,exam,semester,session\n';
    const sample = `20241234567,Chinedu Okafor,CSC 201,3,26,58,1st Semester,${activeSess}\n20249876543,Adaeze Nnadi,CSC 201,3,24,51,1st Semester,${activeSess}\n`;
    const blob = new Blob([headers + sample], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'nacos_futo_results_template.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <PortalAdminLayout
      title="Academic Results & Student CGPA Standing"
      subtitle="Inspect individual student academic records, cumulative CGPAs, degree classifications, and semester result grids"
    >
      <div className="space-y-6">
        {/* Toast alert */}
        {toastMessage && (
          <div
            className={`fixed bottom-6 right-6 z-50 px-4 py-3 rounded-lg shadow-xl text-xs font-semibold flex items-center gap-2 ${
              toastMessage.type === 'error' ? 'bg-red-600 text-white' : 'bg-[#138601] text-white'
            }`}
          >
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{toastMessage.text}</span>
          </div>
        )}

        {/* Level Restriction Alert */}
        {isLevelRestricted && (
          <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800/60 flex items-center justify-between gap-3 text-amber-900 dark:text-amber-200 text-xs">
            <div className="flex items-center gap-2.5">
              <Lock className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
              <span>
                <strong>Academic Scope Restriction Active:</strong> Grade uploads and student records are restricted to{' '}
                <strong>{adminSession.assigned_level} Level</strong> students.
              </span>
            </div>
            <span className="px-2.5 py-0.5 rounded font-bold uppercase text-[10px] bg-amber-200 dark:bg-amber-900/60 text-amber-800 dark:text-amber-200 border border-amber-300 dark:border-amber-700">
              {adminSession.assigned_level}L Coordinator
            </span>
          </div>
        )}

        {/* =====================================================================
            VIEW 1: STUDENT DIRECTORY OVERVIEW (CGPA, LEVEL & DEGREE CLASS)
           ===================================================================== */}
        {!selectedStudent ? (
          <>
            {/* Top Header & Actions */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white dark:bg-[#083002] p-5 sm:p-6 rounded-xl border border-gray-200 dark:border-[#138601]/25 shadow-xs">
              <div>
                <div className="inline-flex items-center gap-2 text-xs font-bold text-[#138601] dark:text-[#4bd043] uppercase tracking-wider mb-1">
                  <Award className="w-3.5 h-3.5" />
                  <span>Individual Academic Standing Directory</span>
                </div>
                <h1 className="text-xl sm:text-2xl font-black text-gray-900 dark:text-white">
                  Student Results & CGPA Roster
                </h1>
                <p className="text-xs sm:text-sm text-gray-500 dark:text-green-200/80 mt-1">
                  Click on any student to inspect their complete academic profile and semester-by-semester result grid.
                </p>
              </div>

              <div className="flex items-center gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setCsvParsedRecords([]);
                    setCsvParseError('');
                    setIsCsvModalOpen(true);
                  }}
                  className="inline-flex items-center justify-center gap-2 px-3.5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-lg transition-colors shadow-xs cursor-pointer"
                >
                  <Upload className="w-4 h-4" />
                  <span>Bulk CSV Upload</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleOpenCreate(null)}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-[#138601] hover:bg-[#0f6c01] text-white text-xs font-bold rounded-lg transition-colors shadow-xs cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Record Single Grade</span>
                </button>
              </div>
            </div>

            {/* Summary KPI Cards */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
              <div className="bg-white dark:bg-[#083002] p-4 rounded-xl border border-gray-200 dark:border-[#138601]/25 shadow-xs">
                <span className="text-[11px] font-semibold text-gray-500 dark:text-green-200/70">Graded Students</span>
                <p className="text-xl sm:text-2xl font-black text-gray-900 dark:text-white mt-1">
                  {directoryMetrics.gradedCount}
                </p>
              </div>

              <div className="bg-white dark:bg-[#083002] p-4 rounded-xl border border-gray-200 dark:border-[#138601]/25 shadow-xs">
                <span className="text-[11px] font-semibold text-blue-600 dark:text-blue-400">Mean CGPA (5.00)</span>
                <p className="text-xl sm:text-2xl font-black text-blue-600 dark:text-blue-400 mt-1 font-mono">
                  {directoryMetrics.avgCgpa}
                </p>
              </div>

              <div className="bg-white dark:bg-[#083002] p-4 rounded-xl border border-gray-200 dark:border-[#138601]/25 shadow-xs">
                <span className="text-[11px] font-semibold text-emerald-600 dark:text-[#4bd043]">First Class Standing</span>
                <p className="text-xl sm:text-2xl font-black text-emerald-600 dark:text-[#4bd043] mt-1">
                  {directoryMetrics.firstClassCount}
                </p>
              </div>

              <div className="bg-white dark:bg-[#083002] p-4 rounded-xl border border-gray-200 dark:border-[#138601]/25 shadow-xs">
                <span className="text-[11px] font-semibold text-gray-500 dark:text-green-200/70">Recorded Course Grades</span>
                <p className="text-xl sm:text-2xl font-black text-gray-900 dark:text-white mt-1">
                  {directoryMetrics.totalCourseEntries}
                </p>
              </div>
            </div>

            {/* Filter Toolbar */}
            <div className="bg-white dark:bg-[#083002] rounded-xl p-4 border border-gray-200 dark:border-[#138601]/25 shadow-xs space-y-3">
              <div className="flex flex-col md:flex-row gap-3 items-center justify-between">
                {/* Search */}
                <div className="relative w-full md:max-w-sm">
                  <Search className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search student name or reg number..."
                    className="w-full pl-10 pr-4 py-2 text-xs rounded-lg border border-gray-200 dark:border-[#138601]/30 bg-gray-50/50 dark:bg-[#041801] text-gray-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-[#138601]"
                  />
                </div>

                {/* Level Filter Tabs */}
                <div className="flex items-center gap-1 overflow-x-auto w-full md:w-auto pb-1 md:pb-0 scrollbar-none">
                  <span className="text-[11px] font-semibold text-gray-400 mr-1 flex items-center gap-1 shrink-0">
                    <Filter className="w-3 h-3" /> Level:
                  </span>
                  {levelOptions.map((lvl) => (
                    <button
                      key={lvl}
                      type="button"
                      onClick={() => setSelectedLevel(lvl)}
                      className={`px-3 py-1.5 rounded text-xs font-bold transition-colors cursor-pointer shrink-0 ${
                        selectedLevel === lvl
                          ? 'bg-[#138601] text-white shadow-xs'
                          : 'bg-gray-100 dark:bg-[#041801] text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-[#138601]/20 border border-gray-200 dark:border-[#138601]/20'
                      }`}
                    >
                      {lvl}
                    </button>
                  ))}
                </div>
              </div>

              {/* Sub-filters: Degree Classification & Roster Scope */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-gray-100 dark:border-[#138601]/15 text-xs">
                <div className="flex flex-wrap items-center gap-3">
                  <div className="flex items-center gap-1.5">
                    <span className="text-gray-500 font-semibold text-[11px]">Class of Degree:</span>
                    <select
                      value={selectedDegreeClass}
                      onChange={(e) => setSelectedDegreeClass(e.target.value)}
                      className="p-1.5 rounded border border-gray-200 dark:border-[#138601]/30 bg-gray-50 dark:bg-[#041801] text-gray-900 dark:text-white text-xs"
                    >
                      <option value="All">All Classifications</option>
                      <option value="First Class">First Class (4.50 – 5.00)</option>
                      <option value="Second Class Upper">Second Class Upper (3.50 – 4.49)</option>
                      <option value="Second Class Lower">Second Class Lower (2.40 – 3.49)</option>
                      <option value="Third Class">Third Class (1.50 – 2.39)</option>
                      <option value="Pass">Pass (1.00 – 1.49)</option>
                      <option value="Fail">Fail / Probation (&lt; 1.00)</option>
                    </select>
                  </div>

                  <div className="inline-flex rounded-lg border border-gray-200 dark:border-[#138601]/30 overflow-hidden bg-gray-50 dark:bg-[#041801]">
                    <button
                      type="button"
                      onClick={() => setStudentScope('graded')}
                      className={`px-2.5 py-1 text-[11px] font-bold cursor-pointer transition-colors ${
                        studentScope === 'graded'
                          ? 'bg-[#138601] text-white'
                          : 'text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-[#083002]'
                      }`}
                    >
                      Students With Results
                    </button>
                    <button
                      type="button"
                      onClick={() => setStudentScope('all')}
                      className={`px-2.5 py-1 text-[11px] font-bold cursor-pointer transition-colors ${
                        studentScope === 'all'
                          ? 'bg-[#138601] text-white'
                          : 'text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-[#083002]'
                      }`}
                    >
                      All Registered Students
                    </button>
                  </div>
                </div>

                {(selectedDegreeClass !== 'All' || selectedLevel !== 'All' || searchQuery) && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedDegreeClass('All');
                      if (!isLevelRestricted) setSelectedLevel('All');
                      setSearchQuery('');
                    }}
                    className="text-[11px] font-semibold text-[#138601] dark:text-[#4bd043] hover:underline cursor-pointer"
                  >
                    Reset Filters
                  </button>
                )}
              </div>
            </div>

            {/* Individual Students Table (Name, Reg No, Level, CGPA, Degree Class) */}
            <div className="bg-white dark:bg-[#083002] rounded-xl border border-gray-200 dark:border-[#138601]/25 shadow-xs overflow-hidden">
              {isLoading ? (
                <div className="p-12 text-center text-xs text-gray-500">Loading student academic records...</div>
              ) : filteredStudents.length === 0 ? (
                <div className="p-12 text-center space-y-2.5">
                  <GraduationCap className="w-9 h-9 text-gray-400 mx-auto" />
                  <p className="text-sm font-bold text-gray-800 dark:text-white">No student result records found</p>
                  <p className="text-xs text-gray-500 max-w-md mx-auto">
                    {studentScope === 'graded'
                      ? 'No students match your current filters, or no grades have been recorded yet. Switch to "All Registered Students" or click "Record Single Grade" to add results.'
                      : 'No registered students match your search criteria.'}
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-gray-50/75 dark:bg-[#041801]/60 text-gray-500 dark:text-green-200/70 border-b border-gray-200 dark:border-[#138601]/20 uppercase tracking-wider font-bold text-[10px]">
                      <tr>
                        <th className="py-3.5 px-4">Student Name & Reg Number</th>
                        <th className="py-3.5 px-4">Current Level</th>
                        <th className="py-3.5 px-4">Graded Courses</th>
                        <th className="py-3.5 px-4">Total CGPA</th>
                        <th className="py-3.5 px-4">Class of Degree</th>
                        <th className="py-3.5 px-4 text-right">Academic Record</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100 dark:divide-[#138601]/15">
                      {filteredStudents.map((st) => {
                        const initials = st.student_name
                          .split(' ')
                          .filter(Boolean)
                          .slice(0, 2)
                          .map((p) => p[0]?.toUpperCase())
                          .join('') || 'ST';

                        return (
                          <tr
                            key={st.matric_number}
                            onClick={() => {
                              setDetailLevelFilter('All');
                              setDetailSemesterFilter('All');
                              setDetailSearchQuery('');
                              navigate(`/results/${encodeURIComponent(st.matric_number)}`);
                            }}
                            className="hover:bg-emerald-50/40 dark:hover:bg-[#062602]/70 transition-colors cursor-pointer group"
                          >
                            <td className="py-3.5 px-4 whitespace-nowrap">
                              <div className="flex items-center gap-3">
                                <div className="w-9 h-9 rounded-full bg-[#138601]/10 dark:bg-[#138601]/25 text-[#138601] dark:text-[#4bd043] font-black text-xs flex items-center justify-center shrink-0 border border-[#138601]/20">
                                  {initials}
                                </div>
                                <div>
                                  <p className="font-bold text-gray-900 dark:text-white group-hover:text-[#138601] dark:group-hover:text-[#4bd043] transition-colors">
                                    {st.student_name}
                                  </p>
                                  <span className="font-mono text-[11px] font-semibold text-gray-500 dark:text-green-200/70">
                                    {st.matric_number}
                                  </span>
                                </div>
                              </div>
                            </td>

                            <td className="py-3.5 px-4 whitespace-nowrap">
                              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-bold bg-gray-100 dark:bg-[#041801] text-gray-800 dark:text-gray-200 border border-gray-200 dark:border-[#138601]/25">
                                <GraduationCap className="w-3.5 h-3.5 text-[#138601] dark:text-[#4bd043]" />
                                {st.levelLabel}
                              </span>
                            </td>

                            <td className="py-3.5 px-4 whitespace-nowrap text-gray-600 dark:text-gray-300">
                              <span className="font-bold text-gray-900 dark:text-white">{st.totalCourses}</span>{' '}
                              {st.totalCourses === 1 ? 'Course' : 'Courses'}
                              <span className="text-[11px] text-gray-400 dark:text-green-200/50 ml-1.5">
                                ({st.totalUnits} Units)
                              </span>
                            </td>

                            <td className="py-3.5 px-4 whitespace-nowrap">
                              {st.cgpa !== null ? (
                                <div className="flex items-baseline gap-1">
                                  <span className="text-sm font-mono font-black text-gray-900 dark:text-white">
                                    {st.formattedCgpa}
                                  </span>
                                  <span className="text-[10px] font-mono text-gray-400">/ 5.00</span>
                                </div>
                              ) : (
                                <span className="text-gray-400 italic">Not calculated</span>
                              )}
                            </td>

                            <td className="py-3.5 px-4 whitespace-nowrap">
                              <span
                                className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${getDegreeClassBadgeStyle(
                                  st.degreeClass
                                )}`}
                              >
                                {st.degreeClass}
                              </span>
                            </td>

                            <td className="py-3.5 px-4 text-right whitespace-nowrap">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setDetailLevelFilter('All');
                                  setDetailSemesterFilter('All');
                                  setDetailSearchQuery('');
                                  navigate(`/results/${encodeURIComponent(st.matric_number)}`);
                                }}
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold text-[#138601] dark:text-[#4bd043] bg-[#138601]/10 dark:bg-[#041801] hover:bg-[#138601] hover:text-white dark:hover:bg-[#138601] dark:hover:text-white border border-[#138601]/25 transition-colors cursor-pointer"
                              >
                                <span>View Result Grid</span>
                                <ChevronRight className="w-3.5 h-3.5" />
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </>
        ) : (
          /* ===================================================================
             VIEW 2: INDIVIDUAL STUDENT PROFILE & RESULT GRID DRILL-DOWN
             =================================================================== */
          <div className="space-y-6">
            {/* Back Navigation & Quick Actions */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => navigate('/results')}
                className="inline-flex items-center gap-2 text-xs font-bold text-gray-700 dark:text-green-100 hover:text-[#138601] dark:hover:text-[#4bd043] bg-white dark:bg-[#083002] px-3.5 py-2 rounded-lg border border-gray-200 dark:border-[#138601]/30 shadow-xs transition-colors cursor-pointer w-fit"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Back to Student Results Roster</span>
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleOpenCreate(selectedStudent)}
                  className="inline-flex items-center gap-2 px-4 py-2 bg-[#138601] hover:bg-[#0f6c01] text-white text-xs font-bold rounded-lg shadow-xs transition-colors cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Record Grade for {selectedStudent.student_name.split(' ')[0]}</span>
                </button>
              </div>
            </div>

            {/* Student Full Profile & Standing Banner */}
            <div className="bg-white dark:bg-[#083002] rounded-xl p-5 sm:p-6 border border-gray-200 dark:border-[#138601]/30 shadow-xs space-y-5">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-5 border-b border-gray-100 dark:border-[#138601]/20">
                <div className="flex items-start sm:items-center gap-4">
                  <div className="w-14 h-14 rounded-2xl bg-[#138601]/10 dark:bg-[#041801] border border-[#138601]/30 text-[#138601] dark:text-[#4bd043] flex items-center justify-center font-black text-lg shrink-0">
                    {selectedStudent.student_name
                      .split(' ')
                      .filter(Boolean)
                      .slice(0, 2)
                      .map((p) => p[0]?.toUpperCase())
                      .join('') || 'ST'}
                  </div>

                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-lg sm:text-xl font-black text-gray-900 dark:text-white">
                        {selectedStudent.student_name}
                      </h2>
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${getDegreeClassBadgeStyle(
                          selectedStudent.degreeClass
                        )}`}
                      >
                        {selectedStudent.degreeClass}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-gray-600 dark:text-green-200/80">
                      <span className="inline-flex items-center gap-1.5 font-mono font-bold text-[#138601] dark:text-[#4bd043]">
                        <User className="w-3.5 h-3.5" />
                        {selectedStudent.matric_number}
                      </span>
                      <span className="inline-flex items-center gap-1.5 font-semibold">
                        <GraduationCap className="w-3.5 h-3.5 text-gray-400" />
                        {selectedStudent.levelLabel}
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <Building2 className="w-3.5 h-3.5 text-gray-400" />
                        {selectedStudent.programme}
                      </span>
                      {selectedStudent.admissionYear && (
                        <span className="inline-flex items-center gap-1.5">
                          <Calendar className="w-3.5 h-3.5 text-gray-400" />
                          Admitted {selectedStudent.admissionYear}
                        </span>
                      )}
                    </div>

                    {(selectedStudent.email || selectedStudent.phone_number) && (
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-gray-500 dark:text-green-200/60 pt-0.5">
                        {selectedStudent.email && (
                          <span className="inline-flex items-center gap-1">
                            <Mail className="w-3 h-3" />
                            {selectedStudent.email}
                          </span>
                        )}
                        {selectedStudent.phone_number && (
                          <span className="inline-flex items-center gap-1">
                            <Phone className="w-3 h-3" />
                            {selectedStudent.phone_number}
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* 4 Individual Academic Standing Metrics */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                <div className="p-4 rounded-xl bg-gray-50 dark:bg-[#041801] border border-gray-200/80 dark:border-[#138601]/25">
                  <span className="text-[11px] font-semibold text-gray-500 dark:text-green-200/70">
                    Cumulative CGPA
                  </span>
                  <div className="flex items-baseline gap-1.5 mt-1">
                    <span className="text-2xl font-black font-mono text-gray-900 dark:text-white">
                      {selectedStudent.formattedCgpa}
                    </span>
                    <span className="text-xs font-mono text-gray-400">/ 5.00</span>
                  </div>
                </div>

                <div className="p-4 rounded-xl bg-gray-50 dark:bg-[#041801] border border-gray-200/80 dark:border-[#138601]/25">
                  <span className="text-[11px] font-semibold text-gray-500 dark:text-green-200/70">
                    Class of Degree
                  </span>
                  <p className="text-base sm:text-lg font-black text-[#138601] dark:text-[#4bd043] mt-1.5 truncate">
                    {selectedStudent.degreeClass}
                  </p>
                </div>

                <div className="p-4 rounded-xl bg-gray-50 dark:bg-[#041801] border border-gray-200/80 dark:border-[#138601]/25">
                  <span className="text-[11px] font-semibold text-gray-500 dark:text-green-200/70">
                    Units & Quality Points
                  </span>
                  <p className="text-base sm:text-lg font-black text-gray-900 dark:text-white mt-1.5 font-mono">
                    {selectedStudent.totalUnits} Units • {selectedStudent.totalQualityPoints} TQP
                  </p>
                </div>

                <div className="p-4 rounded-xl bg-gray-50 dark:bg-[#041801] border border-gray-200/80 dark:border-[#138601]/25">
                  <span className="text-[11px] font-semibold text-gray-500 dark:text-green-200/70">
                    Course Clearance
                  </span>
                  <p className="text-base sm:text-lg font-black mt-1.5">
                    <span className="text-emerald-600 dark:text-[#4bd043]">{selectedStudent.passedCount} Passed</span>
                    <span className="text-gray-400 mx-1.5">•</span>
                    <span className={selectedStudent.carryOverCount > 0 ? 'text-red-500' : 'text-gray-400'}>
                      {selectedStudent.carryOverCount} Carry Over
                    </span>
                  </p>
                </div>
              </div>
            </div>

            {/* Filter Bar Inside Student's Result Grid */}
            <div className="bg-white dark:bg-[#083002] rounded-xl p-4 border border-gray-200 dark:border-[#138601]/25 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
              <div className="relative w-full sm:max-w-xs">
                <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={detailSearchQuery}
                  onChange={(e) => setDetailSearchQuery(e.target.value)}
                  placeholder="Filter student's courses..."
                  className="w-full pl-9 pr-3 py-1.5 text-xs rounded-lg border border-gray-200 dark:border-[#138601]/30 bg-gray-50 dark:bg-[#041801] text-gray-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-[#138601]"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <div className="flex items-center gap-1.5">
                  <span className="text-gray-500 font-semibold text-[11px]">Level:</span>
                  <select
                    value={detailLevelFilter}
                    onChange={(e) => setDetailLevelFilter(e.target.value)}
                    className="p-1.5 rounded border border-gray-200 dark:border-[#138601]/30 bg-gray-50 dark:bg-[#041801] text-gray-900 dark:text-white text-xs"
                  >
                    {levelOptions.map((lvl) => (
                      <option key={lvl} value={lvl}>
                        {lvl === 'All' ? 'All Levels' : lvl}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex items-center gap-1.5">
                  <span className="text-gray-500 font-semibold text-[11px]">Semester:</span>
                  <select
                    value={detailSemesterFilter}
                    onChange={(e) => setDetailSemesterFilter(e.target.value)}
                    className="p-1.5 rounded border border-gray-200 dark:border-[#138601]/30 bg-gray-50 dark:bg-[#041801] text-gray-900 dark:text-white text-xs"
                  >
                    <option value="All">All Semesters</option>
                    <option value="1st">1st Semester (Harmattan)</option>
                    <option value="2nd">2nd Semester (Rain)</option>
                  </select>
                </div>
              </div>
            </div>

            {/* Semester-by-Semester Result Grids */}
            {selectedStudentSemesterGroups.length === 0 ? (
              <div className="bg-white dark:bg-[#083002] rounded-xl border border-gray-200 dark:border-[#138601]/25 p-12 text-center space-y-3">
                <BookOpen className="w-8 h-8 text-gray-400 mx-auto" />
                <p className="text-sm font-bold text-gray-800 dark:text-white">
                  No course results recorded for this student yet
                </p>
                <p className="text-xs text-gray-500">
                  Click &ldquo;Record Grade for {selectedStudent.student_name.split(' ')[0]}&rdquo; above to add semester results.
                </p>
              </div>
            ) : (
              <div className="space-y-5">
                {selectedStudentSemesterGroups.map((semGroup) => (
                  <div
                    key={semGroup.key}
                    className="bg-white dark:bg-[#083002] rounded-xl border border-gray-200 dark:border-[#138601]/25 shadow-xs overflow-hidden"
                  >
                    {/* Semester Card Header */}
                    <div className="px-5 py-3.5 bg-gray-50/90 dark:bg-[#041801]/80 border-b border-gray-200 dark:border-[#138601]/20 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <span className="px-2.5 py-0.5 rounded bg-[#138601] text-white font-bold text-[11px]">
                          {semGroup.level} Level
                        </span>
                        <h3 className="text-xs sm:text-sm font-extrabold text-gray-900 dark:text-white">
                          {semGroup.semester}
                        </h3>
                        <span className="text-xs font-mono text-gray-500 dark:text-green-200/70">
                          • {semGroup.session} Session
                        </span>
                      </div>

                      <div className="flex items-center gap-4 text-xs">
                        <span className="text-gray-500 dark:text-green-200/70">
                          Units: <strong className="text-gray-900 dark:text-white font-mono">{semGroup.totalUnits}</strong>
                        </span>
                        <span className="text-gray-500 dark:text-green-200/70">
                          Points: <strong className="text-gray-900 dark:text-white font-mono">{semGroup.totalQualityPoints}</strong>
                        </span>
                        <span className="px-2.5 py-1 rounded-md bg-emerald-100/80 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300 font-bold font-mono">
                          Semester GPA: {semGroup.formattedGpa}
                        </span>
                      </div>
                    </div>

                    {/* Semester Course Result Grid Table */}
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-gray-50/40 dark:bg-[#041801]/35 text-gray-500 dark:text-green-200/70 border-b border-gray-100 dark:border-[#138601]/15 uppercase tracking-wider font-bold text-[10px]">
                          <tr>
                            <th className="py-2.5 px-4">Course Code & Title</th>
                            <th className="py-2.5 px-4">Units</th>
                            <th className="py-2.5 px-4">CA (40)</th>
                            <th className="py-2.5 px-4">Exam (60)</th>
                            <th className="py-2.5 px-4">Total</th>
                            <th className="py-2.5 px-4">Grade</th>
                            <th className="py-2.5 px-4">GP</th>
                            <th className="py-2.5 px-4">Remark</th>
                            <th className="py-2.5 px-4 text-right">Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100 dark:divide-[#138601]/15">
                          {semGroup.courses.map((r) => {
                            const isPass = r.grade !== 'F';
                            return (
                              <tr key={r.id} className="hover:bg-gray-50/50 dark:hover:bg-[#062602]/50 transition-colors">
                                <td className="py-3 px-4">
                                  <span className="font-mono font-bold text-gray-900 dark:text-white">
                                    {r.course_code}
                                  </span>
                                  <p className="text-[11px] text-gray-500 dark:text-green-200/70">
                                    {r.course_title}
                                  </p>
                                </td>

                                <td className="py-3 px-4 font-mono font-semibold text-gray-700 dark:text-gray-300">
                                  {r.units || r.credit_units || 3}
                                </td>

                                <td className="py-3 px-4 font-mono text-gray-600 dark:text-gray-300">
                                  {r.test ?? '—'}
                                </td>

                                <td className="py-3 px-4 font-mono text-gray-600 dark:text-gray-300">
                                  {r.exam ?? '—'}
                                </td>

                                <td className="py-3 px-4 font-mono font-extrabold text-gray-900 dark:text-white">
                                  {r.score ?? '—'}
                                </td>

                                <td className="py-3 px-4 whitespace-nowrap">
                                  <span className={`px-2 py-0.5 rounded font-black text-xs ${getGradeBadgeStyle(r.grade)}`}>
                                    {r.grade}
                                  </span>
                                </td>

                                <td className="py-3 px-4 font-mono font-bold text-gray-700 dark:text-gray-300">
                                  {r.gp ?? '—'}
                                </td>

                                <td className="py-3 px-4 whitespace-nowrap">
                                  <span
                                    className={`text-[11px] font-bold ${
                                      isPass ? 'text-emerald-600 dark:text-[#4bd043]' : 'text-red-500'
                                    }`}
                                  >
                                    {isPass ? 'Passed' : 'Carry Over'}
                                  </span>
                                </td>

                                <td className="py-3 px-4 text-right whitespace-nowrap">
                                  <div className="inline-flex items-center gap-1">
                                    <button
                                      type="button"
                                      onClick={() => handleOpenEdit(r, selectedStudent)}
                                      className="p-1.5 rounded text-blue-600 hover:bg-blue-50 dark:hover:bg-[#041801] cursor-pointer"
                                      title="Edit Grade"
                                    >
                                      <Edit3 className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setDeleteConfirmResult(r)}
                                      className="p-1.5 rounded text-red-500 hover:bg-red-50 dark:hover:bg-[#041801] cursor-pointer"
                                      title="Delete Result"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Manual Record / Update Single Grade Modal */}
        {isManualModalOpen && (
          <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="bg-white dark:bg-[#083002] border border-gray-200 dark:border-[#138601]/40 rounded-xl w-full max-w-lg shadow-2xl overflow-hidden p-6 space-y-4">
              <div className="flex items-center justify-between pb-2 border-b border-gray-100 dark:border-[#138601]/20">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-lg bg-[#138601]/10 text-[#138601] dark:text-[#4bd043] flex items-center justify-center">
                    <Award className="w-4 h-4" />
                  </div>
                  <h3 className="text-base font-bold text-gray-900 dark:text-white">
                    {editingResult ? 'Update Student Grade' : 'Record Student Grade'}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setIsManualModalOpen(false)}
                  className="p-1 rounded text-gray-400 hover:text-gray-700 dark:hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleSaveManualResult} className="space-y-4 text-xs">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold mb-1 text-gray-700 dark:text-gray-300">
                      Matric / Reg Number *
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. 20241234567"
                      value={formData.matric_number}
                      onChange={(e) => handleMatricInputChange(e.target.value)}
                      className="w-full p-2 rounded border border-gray-200 dark:border-[#138601]/30 bg-gray-50 dark:bg-[#041801] text-gray-900 dark:text-white font-mono font-bold"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold mb-1 text-gray-700 dark:text-gray-300">
                      Student Full Name
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. Chinedu Okafor"
                      value={formData.student_name}
                      onChange={(e) => setFormData({ ...formData, student_name: e.target.value })}
                      className="w-full p-2 rounded border border-gray-200 dark:border-[#138601]/30 bg-gray-50 dark:bg-[#041801] text-gray-900 dark:text-white"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-semibold mb-1 text-gray-700 dark:text-gray-300">
                    Course Selection *
                  </label>
                  <select
                    value={formData.course_code}
                    onChange={(e) => handleSelectCourseInForm(e.target.value)}
                    className="w-full p-2 rounded border border-gray-200 dark:border-[#138601]/30 bg-gray-50 dark:bg-[#041801] text-gray-900 dark:text-white font-bold"
                  >
                    {courseOptions.map((c) => (
                      <option key={c.id || c.code} value={c.code}>
                        {c.code} — {c.title} ({c.units || c.credit_units || 3} Units)
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="block font-semibold mb-1 text-gray-700 dark:text-gray-300">Level</label>
                    <select
                      disabled={isLevelRestricted}
                      value={formData.level}
                      onChange={(e) => setFormData({ ...formData, level: parseInt(e.target.value, 10) || 100 })}
                      className="w-full p-2 rounded border border-gray-200 dark:border-[#138601]/30 bg-gray-50 dark:bg-[#041801] text-gray-900 dark:text-white"
                    >
                      {[100, 200, 300, 400, 500].map((lvl) => (
                        <option key={lvl} value={lvl}>
                          {lvl} Level
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block font-semibold mb-1 text-gray-700 dark:text-gray-300">Semester</label>
                    <select
                      value={formData.semester}
                      onChange={(e) => setFormData({ ...formData, semester: e.target.value })}
                      className="w-full p-2 rounded border border-gray-200 dark:border-[#138601]/30 bg-gray-50 dark:bg-[#041801] text-gray-900 dark:text-white"
                    >
                      <option value="1st Semester">1st Semester</option>
                      <option value="2nd Semester">2nd Semester</option>
                    </select>
                  </div>

                  <div>
                    <label className="block font-semibold mb-1 text-gray-700 dark:text-gray-300">Session</label>
                    <input
                      type="text"
                      value={formData.session}
                      onChange={(e) => setFormData({ ...formData, session: e.target.value })}
                      className="w-full p-2 rounded border border-gray-200 dark:border-[#138601]/30 bg-gray-50 dark:bg-[#041801] text-gray-900 dark:text-white"
                    />
                  </div>
                </div>

                {/* Entry Mode Toggle & Inputs */}
                <div className="p-3.5 rounded-xl bg-gray-50 dark:bg-[#041801] border border-gray-200 dark:border-[#138601]/25 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold text-gray-600 dark:text-gray-300">Grading Input Mode:</span>
                    <div className="inline-flex rounded-md border border-gray-200 dark:border-[#138601]/30 overflow-hidden bg-white dark:bg-[#083002]">
                      <button
                        type="button"
                        onClick={() => setFormData({ ...formData, entry_mode: 'score' })}
                        className={`px-2.5 py-1 text-[11px] font-bold cursor-pointer ${
                          formData.entry_mode === 'score'
                            ? 'bg-[#138601] text-white'
                            : 'text-gray-600 dark:text-gray-300'
                        }`}
                      >
                        CA + Exam Score
                      </button>
                      <button
                        type="button"
                        onClick={() => setFormData({ ...formData, entry_mode: 'grade' })}
                        className={`px-2.5 py-1 text-[11px] font-bold cursor-pointer ${
                          formData.entry_mode === 'grade'
                            ? 'bg-[#138601] text-white'
                            : 'text-gray-600 dark:text-gray-300'
                        }`}
                      >
                        Letter Grade (A–F)
                      </button>
                    </div>
                  </div>

                  {formData.entry_mode === 'score' ? (
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block font-semibold mb-1 text-gray-700 dark:text-gray-300">
                          CA Test Score (Max 40)
                        </label>
                        <input
                          type="number"
                          min="0"
                          max="40"
                          required
                          value={formData.test}
                          onChange={(e) => setFormData({ ...formData, test: parseFloat(e.target.value) || 0 })}
                          className="w-full p-2 rounded border border-gray-200 dark:border-[#138601]/30 bg-white dark:bg-[#062602] text-gray-900 dark:text-white font-mono font-bold"
                        />
                      </div>

                      <div>
                        <label className="block font-semibold mb-1 text-gray-700 dark:text-gray-300">
                          Exam Score (Max 60)
                        </label>
                        <input
                          type="number"
                          min="0"
                          max="60"
                          required
                          value={formData.exam}
                          onChange={(e) => setFormData({ ...formData, exam: parseFloat(e.target.value) || 0 })}
                          className="w-full p-2 rounded border border-gray-200 dark:border-[#138601]/30 bg-white dark:bg-[#062602] text-gray-900 dark:text-white font-mono font-bold"
                        />
                      </div>
                    </div>
                  ) : (
                    <div>
                      <label className="block font-semibold mb-1 text-gray-700 dark:text-gray-300">
                        Official Letter Grade
                      </label>
                      <select
                        value={formData.grade}
                        onChange={(e) => setFormData({ ...formData, grade: e.target.value })}
                        className="w-full p-2 rounded border border-gray-200 dark:border-[#138601]/30 bg-white dark:bg-[#062602] text-gray-900 dark:text-white font-bold"
                      >
                        {SUPPORTED_LETTER_GRADES.map((g) => (
                          <option key={g} value={g}>
                            Grade {g} ({letterGradeToPoint(g)?.toFixed(1)} Points)
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  {/* Calculated FUTO Outcome */}
                  <div className="flex items-center justify-between pt-2 border-t border-gray-200 dark:border-[#138601]/20">
                    <span className="text-[11px] font-semibold text-gray-500">Calculated Outcome:</span>
                    <div className="flex items-center gap-2 font-bold">
                      {liveGrade.score !== null && <span>Total: {liveGrade.score}/100</span>}
                      <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 text-xs">
                        Grade {liveGrade.grade} ({liveGrade.gp} GP)
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2 pt-2 border-t border-gray-100 dark:border-[#138601]/20">
                  <button
                    type="button"
                    onClick={() => setIsManualModalOpen(false)}
                    className="px-4 py-2 rounded text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-[#041801] cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSaving}
                    className="px-5 py-2 bg-[#138601] hover:bg-[#0f6c01] text-white font-bold rounded shadow-xs cursor-pointer inline-flex items-center gap-1.5 disabled:opacity-50"
                  >
                    {isSaving ? <Loader className="w-3.5 h-3.5 animate-spin" /> : null}
                    <span>{isSaving ? 'Saving...' : editingResult ? 'Update Grade' : 'Record Grade'}</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Bulk CSV Upload Modal */}
        {isCsvModalOpen && (
          <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
            <div className="bg-white dark:bg-[#083002] border border-gray-200 dark:border-[#138601]/40 rounded-xl w-full max-w-2xl shadow-2xl p-6 space-y-4 my-8">
              <div className="flex items-center justify-between pb-2 border-b border-gray-100 dark:border-[#138601]/20">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
                    <Upload className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-gray-900 dark:text-white">Batch Results CSV Upload</h3>
                    <p className="text-[11px] text-gray-500">
                      Upload bulk examination scores from departmental spreadsheets
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setIsCsvModalOpen(false)}
                  className="p-1 rounded text-gray-400 hover:text-gray-700 dark:hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-4 text-xs">
                <div className="flex items-center justify-between p-3 rounded-xl bg-blue-50/70 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-900/40">
                  <div>
                    <p className="font-semibold text-blue-900 dark:text-blue-200">
                      Need the official formatting template?
                    </p>
                    <p className="text-[11px] text-blue-700 dark:text-blue-300">
                      Download the standard CSV template containing proper header columns.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleDownloadCsvTemplate}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs shadow-xs cursor-pointer shrink-0"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download CSV Template</span>
                  </button>
                </div>

                {/* File Picker */}
                <div
                  onClick={() => fileInputRef.current?.click()}
                  className="border-2 border-dashed border-gray-300 dark:border-[#138601]/30 rounded-xl p-6 text-center cursor-pointer hover:border-[#138601] dark:hover:border-[#4bd043] transition-colors"
                >
                  <Upload className="w-8 h-8 text-gray-400 mx-auto mb-2" />
                  <p className="font-bold text-gray-800 dark:text-white">
                    {csvFileName ? `Selected: ${csvFileName}` : 'Click to select CSV score spreadsheet'}
                  </p>
                  <p className="text-[11px] text-gray-500 mt-1">
                    Accepts UTF-8 .csv files with matric_number, course_code, test, exam
                  </p>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".csv"
                    onChange={handleCsvFileSelect}
                    className="hidden"
                  />
                </div>

                {/* Error Banner */}
                {csvParseError && (
                  <div className="p-3 rounded-lg bg-red-50 text-red-700 border border-red-200 flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{csvParseError}</span>
                  </div>
                )}

                {/* Pre-Upload Validation Preview */}
                {csvParsedRecords.length > 0 && (
                  <div className="space-y-2">
                    <span className="font-bold text-gray-800 dark:text-white block">
                      Validated Records Preview ({csvParsedRecords.length} ready)
                    </span>

                    <div className="max-h-48 overflow-y-auto border border-gray-200 dark:border-[#138601]/25 rounded-lg">
                      <table className="w-full text-left text-[11px]">
                        <thead className="bg-gray-100 dark:bg-[#041801] sticky top-0 font-bold text-gray-600 dark:text-gray-300">
                          <tr>
                            <th className="p-2">Matric</th>
                            <th className="p-2">Student</th>
                            <th className="p-2">Course</th>
                            <th className="p-2">CA</th>
                            <th className="p-2">Exam</th>
                            <th className="p-2">Total</th>
                            <th className="p-2">Grade</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100 dark:divide-[#138601]/15">
                          {csvParsedRecords.slice(0, 15).map((rec, i) => (
                            <tr key={i}>
                              <td className="p-2 font-mono">{rec.matric_number}</td>
                              <td className="p-2">{rec.student_name}</td>
                              <td className="p-2 font-bold">{rec.course_code}</td>
                              <td className="p-2 font-mono">{rec.test}</td>
                              <td className="p-2 font-mono">{rec.exam}</td>
                              <td className="p-2 font-mono font-bold">{rec.score}</td>
                              <td className="p-2 font-bold text-[#138601]">{rec.grade}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                      {csvParsedRecords.length > 15 && (
                        <p className="text-[10px] text-gray-400 text-center py-1 bg-gray-50 dark:bg-[#041801]">
                          ...and {csvParsedRecords.length - 15} more records
                        </p>
                      )}
                    </div>
                  </div>
                )}

                <div className="flex items-center justify-end gap-2 pt-3 border-t border-gray-100 dark:border-[#138601]/20">
                  <button
                    type="button"
                    onClick={() => setIsCsvModalOpen(false)}
                    className="px-4 py-2 rounded text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-[#041801] cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={csvParsedRecords.length === 0 || isUploadingCsv}
                    onClick={handleConfirmBatchUpload}
                    className="px-5 py-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-bold rounded shadow-xs cursor-pointer flex items-center gap-1.5"
                  >
                    {isUploadingCsv ? 'Processing Upload...' : `Import ${csvParsedRecords.length} Grades`}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Delete Confirmation Modal */}
        {deleteConfirmResult && (
          <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="bg-white dark:bg-[#083002] border border-gray-200 dark:border-red-500/40 rounded-xl w-full max-w-sm shadow-2xl p-6 space-y-4">
              <div className="flex items-center gap-3 text-red-600">
                <Trash2 className="w-5 h-5 shrink-0" />
                <h3 className="text-base font-bold text-gray-900 dark:text-white">Delete Result Record?</h3>
              </div>
              <p className="text-xs text-gray-600 dark:text-gray-300">
                Are you sure you want to remove the grade record for{' '}
                <strong>{deleteConfirmResult.matric_number}</strong> in{' '}
                <strong>{deleteConfirmResult.course_code}</strong>?
              </p>
              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setDeleteConfirmResult(null)}
                  className="px-3 py-1.5 rounded text-xs text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-[#041801] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleDeleteResult}
                  className="px-4 py-1.5 bg-red-600 hover:bg-red-700 text-white font-bold rounded text-xs shadow-xs cursor-pointer"
                >
                  Confirm Delete
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </PortalAdminLayout>
  );
}
