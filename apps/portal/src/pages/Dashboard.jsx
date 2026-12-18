import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  GraduationCap,
  CreditCard,
  BookOpen,
  User,
  ArrowUpRight,
  CheckCircle,
  BadgeCheck,
  TrendingUp,
  Info,
  BarChart3,
  Wallet,
  Coins,
  Banknote,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Clock,
  Bell,
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
  Megaphone,
  Calendar,
  Plus,
  Edit3,
  Trash2,
  X,
  Save
} from 'lucide-react';
import PortalLayout from '../components/PortalLayout';
import PortalEventsSection from '../components/PortalEventsSection';
import { 
  supabase, 
  getLocalPaymentsDatabase, 
  fetchResultsForStudent, 
  fetchCourses, 
  getDepartmentalDuesFee,
  getIdCardSettings,
  initAcademicSessionSync,
  getCachedStudentClearance,
  getStudentClearanceSummary,
  invalidateStudentDataCache,
  fetchStudentSavedResults,
  saveStudentCourseResult,
  deleteStudentCourseResult,
  fetchAcademicSettingsFromDatabase,
  getMatchingCoursesForRecord
} from '@nacos/supabase';
import { enrichStudentProfile } from '@nacos/supabase/auth';
import { 
  calculateAcademicProgression, 
  getActiveAcademicSession, 
  getActiveAcademicSemester,
  getStudentApplicableLevelSessions,
  getEligibleAcademicRecords,
  onAcademicSessionChange 
} from '@nacos/config/academic';
import {
  calculateCumulativeCGPA,
  SUPPORTED_LETTER_GRADES
} from '@nacos/config/grading';

const Dashboard = () => {
  const [user, setUser] = useState(() => {
    if (typeof window !== 'undefined') {
      const stored = localStorage.getItem('nacos_user');
      if (stored) {
        try {
          return JSON.parse(stored);
        } catch (e) { }
      }
    }
    return {};
  });

  const navigate = useNavigate();

  // Instant synchronous cache pre-load to eliminate ₦0 and unverified state flashes
  const initialCache = getCachedStudentClearance(user);

  const [isPaid, setIsPaid] = useState(() => initialCache?.isPaid ?? false);
  const [verified, setVerified] = useState(false); // true once DB confirms student exists
  const [totalLifetimePayments, setTotalLifetimePayments] = useState(() => initialCache?.totalPaid ?? null);
  const [totalPayable, setTotalPayable] = useState(() => initialCache?.totalPayable ?? null);
  const [pendingObligationsCount, setPendingObligationsCount] = useState(() => initialCache?.pendingObligationsCount ?? 0);
  const [coursesCount, setCoursesCount] = useState(() => initialCache?.coursesCount ?? null);
  const [resultsPublishedCount, setResultsPublishedCount] = useState(() => initialCache?.resultsPublishedCount ?? null);
  const [statsLoading, setStatsLoading] = useState(() => !initialCache);
  const [statsError, setStatsError] = useState(false);

  // Assigned courses & inline grade entry state
  const [activeSession, setActiveSession] = useState(getActiveAcademicSession);
  const [activeSemester, setActiveSemester] = useState(getActiveAcademicSemester);
  const [coursesList, setCoursesList] = useState([]);
  const [savedResultsList, setSavedResultsList] = useState([]);
  const [savedResultsMap, setSavedResultsMap] = useState({});
  const [savedResultsByKey, setSavedResultsByKey] = useState({});
  const [coursesLoading, setCoursesLoading] = useState(true);
  const [savingCourseKey, setSavingCourseKey] = useState(null);
  const [selectedCourseLevelFilter, setSelectedCourseLevelFilter] = useState('current');
  const [selectedCourseSemesterFilter, setSelectedCourseSemesterFilter] = useState('all');
  const [gradeSaveFeedback, setGradeSaveFeedback] = useState(null);
  const [isCourseModalOpen, setIsCourseModalOpen] = useState(false);
  const [editingCourseEntry, setEditingCourseEntry] = useState(null);
  const [isSavingModalCourse, setIsSavingModalCourse] = useState(false);
  const [courseFormError, setCourseFormError] = useState('');
  const [courseForm, setCourseForm] = useState({
    code: '',
    title: '',
    credit_units: 3,
    level: '100 Level',
    semester: 'First Semester',
    academic_session: getActiveAcademicSession(),
    grade: 'A'
  });

  const [levelClearanceMatrix, setLevelClearanceMatrix] = useState(() => initialCache?.levelClearanceMatrix ?? {
    '100': { dues: false, duesAmount: 0, idCard: false },
    '200': { dues: false, duesAmount: 0, idCard: false },
    '300': { dues: false, duesAmount: 0, idCard: false },
    '400': { dues: false, duesAmount: 0, idCard: false },
    '500': { dues: false, duesAmount: 0, idCard: false }
  });

  const deriveLevelNum = (u) => {
    if (!u) return '100';
    const prog = calculateAcademicProgression(u);
    if (prog && prog.valid) {
      if (prog.isGraduated) {
        const dur = prog.programmeDuration || 5;
        return String(dur * 100);
      }
      if (prog.numericLevel) {
        return String(Math.min(5, Math.max(1, prog.numericLevel)) * 100);
      }
    }
    const raw = String(u?.level || u?.current_level || '100');
    const match = raw.match(/\d{3}/);
    return match ? match[0] : '100';
  };

  const studentLevelNum = deriveLevelNum(user);

  // Authoritatively load student payment history and level-by-level clearance from database cache service
  const loadStudentClearanceHistory = async (currentUser, { forceRefresh = false } = {}) => {
    try {
      const summary = await getStudentClearanceSummary(currentUser, { forceRefresh });
      if (summary) {
        if (summary.totalPaid !== null) setTotalLifetimePayments(summary.totalPaid);
        if (summary.totalPayable !== null) setTotalPayable(summary.totalPayable);
        setPendingObligationsCount(summary.pendingObligationsCount ?? 0);
        if (summary.levelClearanceMatrix) setLevelClearanceMatrix(summary.levelClearanceMatrix);
        setIsPaid(Boolean(summary.isPaid));
        if (summary.coursesCount !== null) setCoursesCount(summary.coursesCount);
        if (summary.resultsPublishedCount !== null) setResultsPublishedCount(summary.resultsPublishedCount);
        setStatsLoading(false);
        setStatsError(Boolean(summary.isError));
      }
    } catch (e) {
      console.warn('Dashboard loadStudentClearanceHistory error:', e);
      setStatsLoading(false);
      setStatsError(true);
    }
  };

  // Verify student exists in Supabase database & sync live profile
  const verifyStudentInDatabase = async (currentUser) => {
    const regNo = currentUser?.registration_number || currentUser?.matric || currentUser?.matricNumber;
    const userId = currentUser?.id;

    if (!regNo && !userId) {
      // Empty session object — return to login
      localStorage.removeItem('nacos_user');
      localStorage.removeItem('nacos_last_activity');
      navigate('/login', { replace: true });
      return false;
    }

    try {
      const strippedRegNo = String(regNo || '').replace(/[^a-zA-Z0-9]/g, '');
      const cleanReg = String(regNo || '').trim();

      // Build search query across multiple potential identifiers in profiles
      let query = supabase.from('profiles').select('id, full_name, first_name, middle_name, last_name, surname, email, phone_number, registration_number, matric_number, department, faculty, programme, programme_duration, admission_year, role, is_active, gender, date_of_birth, residential_address, bio, campus_zone, cloudinary_public_id, profile_photo_url, avatar_url, photo_alt, created_at, updated_at').limit(1);

      const filterConditions = [];
      if (userId && /^[0-9a-fA-F-]{36}$/.test(userId)) {
        filterConditions.push(`id.eq.${userId}`);
      }
      if (cleanReg) {
        filterConditions.push(`registration_number.ilike.${cleanReg}`);
        filterConditions.push(`matric_number.ilike.${cleanReg}`);
      }
      if (strippedRegNo && strippedRegNo !== cleanReg) {
        filterConditions.push(`registration_number.ilike.${strippedRegNo}`);
        filterConditions.push(`matric_number.ilike.${strippedRegNo}`);
      }
      if (currentUser?.email) {
        filterConditions.push(`email.ilike.${currentUser.email.trim()}`);
      }

      if (filterConditions.length > 0) {
        query = query.or(filterConditions.join(','));
      }

      const timeoutPromise = new Promise((_, reject) => setTimeout(() => reject(new Error('DB verify timeout')), 3000));
      const { data } = await Promise.race([query.maybeSingle(), timeoutPromise]);

      if (data) {
        if (data.is_active === false) {
          // Account exists but has been explicitly deactivated by administration
          localStorage.removeItem('nacos_user');
          localStorage.removeItem('nacos_last_activity');
          navigate('/login?reason=deactivated', { replace: true });
          return false;
        }

        // Merge latest live Supabase database attributes with user state and authoritatively enrich progression
        const mergedUser = enrichStudentProfile({ ...currentUser, ...data }) || { ...currentUser, ...data };
        setUser(mergedUser);
        localStorage.setItem('nacos_user', JSON.stringify(mergedUser));
        await loadStudentClearanceHistory(mergedUser);
        setVerified(true);
        return true;
      }

      // If not found in profiles (e.g. legacy registered student, verified roster, or RLS restriction):
      // NEVER bounce out an already authenticated student! Preserve their valid session and enrich profile.
      const enrichedUser = enrichStudentProfile(currentUser) || currentUser;
      setUser(enrichedUser);
      localStorage.setItem('nacos_user', JSON.stringify(enrichedUser));
      await loadStudentClearanceHistory(enrichedUser);
      setVerified(true);
      return true;
    } catch (err) {
      console.warn('DB verification network notice:', err);
      const enrichedUser = enrichStudentProfile(currentUser) || currentUser;
      setUser(enrichedUser);
      await loadStudentClearanceHistory(enrichedUser);
      setVerified(true);
      return true;
    }
  };

  // Load assigned courses & student saved grades for Dashboard
  const loadAssignedCoursesAndGrades = async (currentUser) => {
    const u = currentUser || user;
    const regNo = u?.registration_number || u?.matric_number || u?.matric || u?.id || '';
    try {
      setCoursesLoading(true);
      const [settingsRes, cRes, rRes] = await Promise.all([
        fetchAcademicSettingsFromDatabase().catch(() => null),
        fetchCourses(),
        regNo ? fetchStudentSavedResults(regNo) : Promise.resolve({ data: [], mapByCourseId: {}, mapByKey: {} })
      ]);
      if (settingsRes?.academicSession) setActiveSession(settingsRes.academicSession);
      if (settingsRes?.activeSemester) setActiveSemester(settingsRes.activeSemester);
      if (cRes?.data) setCoursesList(cRes.data);
      if (Array.isArray(rRes?.data)) setSavedResultsList(rRes.data);
      if (rRes?.mapByCourseId) setSavedResultsMap(rRes.mapByCourseId);
      if (rRes?.mapByKey) setSavedResultsByKey(rRes.mapByKey);
    } catch (err) {
      console.warn('Dashboard loadAssignedCoursesAndGrades notice:', err);
    } finally {
      setCoursesLoading(false);
    }
  };

  useEffect(() => {
    initAcademicSessionSync();
    const handleUserUpdate = async () => {
      const stored = localStorage.getItem('nacos_user');
      if (!stored) {
        navigate('/login', { replace: true });
        return;
      }
      try {
        const parsed = JSON.parse(stored);
        await verifyStudentInDatabase(parsed);
        loadAssignedCoursesAndGrades(parsed);
      } catch (e) {
        console.error(e);
      }
    };

    handleUserUpdate();
    window.addEventListener('storage', handleUserUpdate);
    window.addEventListener('nacos_user_updated', handleUserUpdate);

    const handleCoursesOrResultsUpdate = () => loadAssignedCoursesAndGrades();
    window.addEventListener('nacos_courses_updated', handleCoursesOrResultsUpdate);
    window.addEventListener('nacos_results_updated', handleCoursesOrResultsUpdate);

    const handleCacheInvalidated = () => {
      const stored = localStorage.getItem('nacos_user');
      if (stored) {
        try {
          const parsed = JSON.parse(stored);
          loadStudentClearanceHistory(parsed, { forceRefresh: true });
        } catch (_) {}
      }
    };
    window.addEventListener('nacos_student_cache_invalidated', handleCacheInvalidated);

    const unsubSession = onAcademicSessionChange(() => {
      invalidateStudentDataCache();
      handleUserUpdate();
    });

    return () => {
      window.removeEventListener('storage', handleUserUpdate);
      window.removeEventListener('nacos_user_updated', handleUserUpdate);
      window.removeEventListener('nacos_courses_updated', handleCoursesOrResultsUpdate);
      window.removeEventListener('nacos_results_updated', handleCoursesOrResultsUpdate);
      window.removeEventListener('nacos_student_cache_invalidated', handleCacheInvalidated);
      if (unsubSession) unsubSession();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const getFirstName = () => {
    if (user.firstName && !user.firstName.toLowerCase().includes('president')) return user.firstName;
    if (user.first_name && !user.first_name.toLowerCase().includes('president')) return user.first_name;
    const fullName = (user.full_name || user.fullName || user.name || '').trim();
    if (fullName.toLowerCase().includes('president') || fullName.toLowerCase().includes('irechukwu')) {
      return 'Emmanuel';
    }
    if (fullName) {
      const parts = fullName.split(/\s+/);
      return parts[0] || 'Student';
    }
    return 'Student';
  };

  const firstName = getFirstName();

  // Compute eligible assigned courses & live CGPA
  const eligibleRecords = React.useMemo(() => {
    return getEligibleAcademicRecords(user, {
      currentYearStart: activeSession,
      currentSemester: activeSemester
    });
  }, [user, activeSession, activeSemester]);

  const assignedCourseEntries = React.useMemo(() => {
    const list = [];
    eligibleRecords.forEach((rec) => {
      const matching = getMatchingCoursesForRecord(coursesList, rec);
      const seenCodes = new Set();

      matching.forEach((c) => {
        const codeUpper = String(c.code || '').trim().toUpperCase();
        seenCodes.add(codeUpper);
        const exactKey = `${codeUpper}__${rec.level}__${rec.academicSession}__${rec.semester}`;
        const fallbackKey = `${codeUpper}__${rec.academicSession}__${rec.semester}`;
        const idMatch = c.id ? savedResultsMap[c.id] : null;
        const safeIdMatch =
          idMatch && idMatch.level === rec.level && idMatch.semester === rec.semester
            ? idMatch
            : null;
        const saved = savedResultsByKey[exactKey] || savedResultsByKey[fallbackKey] || safeIdMatch;

        list.push({
          ...c,
          savedResultId: saved?.id || null,
          isCustomCourse: false,
          termKey: rec.key,
          termLevel: rec.level,
          numericLevel: rec.numericLevel,
          termSemester: rec.semester,
          termSession: rec.academicSession,
          isCurrentTerm: rec.isCurrent,
          grade: saved?.grade || '',
          score: saved?.score ?? '',
          gradePoint: saved?.grade_point ?? null,
          qualityPoints: saved?.quality_points ?? null,
          isSaved: Boolean(saved?.grade)
        });
      });

      // Merge student-added courses saved to their profile for this exact level & semester
      savedResultsList.forEach((sr) => {
        const srCode = String(sr.course_code || '').trim().toUpperCase();
        const srLvlNum = sr.numericLevel || parseInt(String(sr.level || '100').replace(/\D/g, ''), 10) || 100;
        const srSem = String(sr.semester || '').toLowerCase().includes('second') ? 'Second Semester' : 'First Semester';
        if (srLvlNum === rec.numericLevel && srSem === rec.semester && !seenCodes.has(srCode)) {
          seenCodes.add(srCode);
          list.push({
            id: sr.course_id || sr.id,
            savedResultId: sr.id,
            isCustomCourse: true,
            code: srCode,
            title: sr.course_title || srCode,
            credit_units: Number(sr.credit_units) || 3,
            level: rec.level,
            semester: rec.semester,
            academic_session: sr.academic_session || rec.academicSession,
            termKey: rec.key,
            termLevel: rec.level,
            numericLevel: rec.numericLevel,
            termSemester: rec.semester,
            termSession: sr.academic_session || rec.academicSession,
            isCurrentTerm: rec.isCurrent,
            grade: sr.grade || '',
            score: sr.score ?? '',
            gradePoint: sr.grade_point ?? null,
            qualityPoints: sr.quality_points ?? null,
            isSaved: Boolean(sr.grade)
          });
        }
      });
    });
    return list;
  }, [eligibleRecords, coursesList, savedResultsList, savedResultsMap, savedResultsByKey]);

  const cumulativeCgpaStats = React.useMemo(() => {
    return calculateCumulativeCGPA(assignedCourseEntries);
  }, [assignedCourseEntries]);

  const visibleDashboardCourses = React.useMemo(() => {
    return assignedCourseEntries.filter((c) => {
      if (selectedCourseLevelFilter !== 'all') {
        const targetLvl = Number(studentLevelNum) || 100;
        if (c.numericLevel !== targetLvl) return false;
      }
      if (selectedCourseSemesterFilter !== 'all' && c.termSemester !== selectedCourseSemesterFilter) {
        return false;
      }
      return true;
    });
  }, [assignedCourseEntries, selectedCourseLevelFilter, selectedCourseSemesterFilter, studentLevelNum]);

  const handleQuickGradeChange = async (courseEntry, newGrade) => {
    if (!newGrade) return;
    const regNo = user?.registration_number || user?.matric_number || user?.matric || '';
    if (!regNo) return;

    const courseKey = `${courseEntry.id || courseEntry.code}__${courseEntry.termLevel}__${courseEntry.termSession}__${courseEntry.termSemester}`;
    setSavingCourseKey(courseKey);
    setGradeSaveFeedback(null);

    try {
      const res = await saveStudentCourseResult({
        id: courseEntry.savedResultId || undefined,
        registrationNumber: regNo,
        studentName: user.fullName || user.full_name || 'Student',
        userId: user.id || null,
        courseId: courseEntry.isCustomCourse ? null : courseEntry.id,
        courseCode: courseEntry.code,
        courseTitle: courseEntry.title,
        creditUnits: courseEntry.credit_units || 3,
        level: courseEntry.termLevel || `${studentLevelNum} Level`,
        semester: courseEntry.termSemester || courseEntry.semester,
        academicSession: courseEntry.termSession || activeSession,
        entryMode: 'grade',
        grade: newGrade
      });

      if (res?.success && res.data) {
        const savedRow = res.data;
        if (savedRow.course_id) {
          setSavedResultsMap((prev) => ({ ...prev, [savedRow.course_id]: savedRow }));
        }
        const levelKey = `${savedRow.course_code}__${savedRow.level}__${savedRow.academic_session}__${savedRow.semester}`;
        const semKey = `${savedRow.course_code}__${savedRow.academic_session}__${savedRow.semester}`;
        setSavedResultsByKey((prev) => ({ ...prev, [levelKey]: savedRow, [semKey]: savedRow }));
        setSavedResultsList((prev) => {
          const idx = prev.findIndex((r) => r.id === savedRow.id);
          if (idx !== -1) {
            const next = [...prev];
            next[idx] = savedRow;
            return next;
          }
          return [savedRow, ...prev];
        });
        setGradeSaveFeedback({ type: 'success', text: `Saved ${newGrade} for ${courseEntry.code} (${courseEntry.termLevel} • ${courseEntry.termSemester})` });
        setTimeout(() => setGradeSaveFeedback(null), 3000);
      } else {
        setGradeSaveFeedback({ type: 'error', text: res?.error || 'Could not save grade.' });
      }
    } catch (err) {
      setGradeSaveFeedback({ type: 'error', text: 'Failed to save grade.' });
    } finally {
      setSavingCourseKey(null);
    }
  };

  const handleOpenAddCourseModal = () => {
    const defaultLevel = `${studentLevelNum} Level`;
    const defaultSemester = selectedCourseSemesterFilter !== 'all' ? selectedCourseSemesterFilter : activeSemester;
    const matchingRec = eligibleRecords.find((r) => r.level === defaultLevel && r.semester === defaultSemester);
    setEditingCourseEntry(null);
    setCourseFormError('');
    setCourseForm({
      code: '',
      title: '',
      credit_units: 3,
      level: defaultLevel,
      semester: defaultSemester,
      academic_session: matchingRec?.academicSession || activeSession,
      grade: 'A'
    });
    setIsCourseModalOpen(true);
  };

  const handleOpenEditCourseModal = (courseEntry) => {
    setEditingCourseEntry(courseEntry);
    setCourseFormError('');
    setCourseForm({
      code: courseEntry.code || '',
      title: courseEntry.title || '',
      credit_units: Number(courseEntry.credit_units) || 3,
      level: courseEntry.termLevel || `${studentLevelNum} Level`,
      semester: courseEntry.termSemester || activeSemester,
      academic_session: courseEntry.termSession || activeSession,
      grade: courseEntry.grade || 'A'
    });
    setIsCourseModalOpen(true);
  };

  const handleSaveModalCourse = async (e) => {
    e.preventDefault();
    const regNo = user?.registration_number || user?.matric_number || user?.matric || '';
    if (!regNo) {
      setCourseFormError('Your student registration number is required to save courses to your profile.');
      return;
    }

    const cleanCode = String(courseForm.code || '').trim().toUpperCase();
    const cleanTitle = String(courseForm.title || '').trim();
    if (!cleanCode) {
      setCourseFormError('Course code is required (e.g. CSC 201).');
      return;
    }
    if (!cleanTitle) {
      setCourseFormError('Course title is required.');
      return;
    }

    setIsSavingModalCourse(true);
    setCourseFormError('');
    try {
      const targetRec = eligibleRecords.find(
        (r) => r.level === courseForm.level && r.semester === courseForm.semester
      );
      const resolvedSession = targetRec?.academicSession || courseForm.academic_session || activeSession;

      const res = await saveStudentCourseResult({
        id: editingCourseEntry?.savedResultId || undefined,
        registrationNumber: regNo,
        studentName: user.fullName || user.full_name || 'Student',
        userId: user.id || null,
        courseId: editingCourseEntry && !editingCourseEntry.isCustomCourse ? editingCourseEntry.id : null,
        courseCode: cleanCode,
        courseTitle: cleanTitle,
        creditUnits: Number(courseForm.credit_units) || 3,
        level: courseForm.level,
        semester: courseForm.semester,
        academicSession: resolvedSession,
        entryMode: 'grade',
        grade: courseForm.grade || 'A'
      });

      if (res?.success && res.data) {
        const savedRow = res.data;
        if (savedRow.course_id) {
          setSavedResultsMap((prev) => ({ ...prev, [savedRow.course_id]: savedRow }));
        }
        const levelKey = `${savedRow.course_code}__${savedRow.level}__${savedRow.academic_session}__${savedRow.semester}`;
        const semKey = `${savedRow.course_code}__${savedRow.academic_session}__${savedRow.semester}`;
        setSavedResultsByKey((prev) => ({ ...prev, [levelKey]: savedRow, [semKey]: savedRow }));
        setSavedResultsList((prev) => {
          const idx = prev.findIndex((r) => r.id === savedRow.id);
          if (idx !== -1) {
            const next = [...prev];
            next[idx] = savedRow;
            return next;
          }
          return [savedRow, ...prev];
        });
        setIsCourseModalOpen(false);
        setGradeSaveFeedback({
          type: 'success',
          text: `${editingCourseEntry ? 'Updated' : 'Added'} ${cleanCode} (${courseForm.level} • ${courseForm.semester}) to your profile.`
        });
        setTimeout(() => setGradeSaveFeedback(null), 4000);
      } else {
        setCourseFormError(res?.error || 'Could not save course.');
      }
    } catch (err) {
      setCourseFormError('Failed to save course. Please try again.');
    } finally {
      setIsSavingModalCourse(false);
    }
  };

  const handleDeleteCustomCourse = async (courseEntry) => {
    const regNo = user?.registration_number || user?.matric_number || user?.matric || '';
    if (!regNo || !courseEntry.savedResultId) return;

    const courseKey = `${courseEntry.id || courseEntry.code}__${courseEntry.termLevel}__${courseEntry.termSession}__${courseEntry.termSemester}`;
    setSavingCourseKey(courseKey);
    try {
      await deleteStudentCourseResult({
        registrationNumber: regNo,
        courseId: courseEntry.id,
        courseCode: courseEntry.code,
        resultId: courseEntry.savedResultId
      });
      setSavedResultsList((prev) => prev.filter((r) => r.id !== courseEntry.savedResultId));
      setGradeSaveFeedback({
        type: 'success',
        text: `Removed ${courseEntry.code} from ${courseEntry.termLevel} (${courseEntry.termSemester}).`
      });
      setTimeout(() => setGradeSaveFeedback(null), 3000);
    } catch (_) {
      setGradeSaveFeedback({ type: 'error', text: 'Could not remove course.' });
    } finally {
      setSavingCourseKey(null);
    }
  };

  // Dynamic course display
  const getCoursesCount = () => {
    if (isGraduated) return 'Degree Conferred (B.Tech)';
    if (!coursesLoading && assignedCourseEntries.length > 0) {
      return `${assignedCourseEntries.length} ${assignedCourseEntries.length === 1 ? 'Course' : 'Courses'} Assigned`;
    }
    if (coursesCount !== null && coursesCount > 0) return `${coursesCount} Courses Synced`;
    return 'FUTO Portal Enrolment';
  };

  // Dynamic published results / CGPA display
  const getResultsCount = () => {
    if (isGraduated) return 'Complete Graduate Record';
    if (cumulativeCgpaStats?.isCalculated) {
      return `CGPA: ${cumulativeCgpaStats.cgpaDisplay} / 5.00`;
    }
    if (resultsPublishedCount !== null && resultsPublishedCount > 0) {
      return `${resultsPublishedCount} ${resultsPublishedCount === 1 ? 'Semester' : 'Semesters'} Published`;
    }
    return 'Enter Course Grades';
  };

  const progression = calculateAcademicProgression(user);
  const isGraduated = Boolean(progression.isGraduated);
  const graduationYear = user.graduation_year || user.expected_graduation_year || new Date().getFullYear();
  const isRevoked = String(user.payment_status).toLowerCase() === 'revoked';

  return (
    <PortalLayout>
      <div className="space-y-6 font-sans">

        {/* Top Header: Clean, open Welcome greeting */}
        <div className="pt-1 pb-1 text-left">
          <h1 className="text-xl sm:text-3xl lg:text-4xl font-extrabold text-gray-900 dark:text-white tracking-tight leading-tight">
            Welcome Back, {firstName}!
          </h1>
        </div>

        {/* Revocation Warning Alert if Dues are Revoked */}
        {isRevoked && (
          <div className="p-4 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-300 dark:border-red-800 flex items-center justify-between gap-3 text-red-900 dark:text-red-200 text-xs shadow-xs">
            <div className="flex items-center gap-2.5">
              <Clock className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0" />
              <span>
                <strong>Clearance Revoked:</strong> Your departmental dues clearance was officially revoked by administration. A new dues payment is required to restore your clearance.
              </span>
            </div>
            <Link
              to="/dues"
              className="px-3 py-1.5 rounded-lg font-bold text-xs bg-red-600 hover:bg-red-700 text-white transition-colors shrink-0"
            >
              Pay Dues Now
            </Link>
          </div>
        )}

        {/* Financial & Academic Summary Metric Cards (Web Standard Rectangular Cards) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">

          {/* Card 1: Total Payable (Amount Student is Owing) */}
          <Link
            to={Number(totalPayable || 0) > 0 ? (isPaid ? "/id-card" : "/dues") : "/dues"}
            className="p-5 rounded-2xl bg-white dark:bg-[#083002] border border-gray-200/90 dark:border-[#138601]/30 hover:border-[#138601] dark:hover:border-[#4bd043] hover:shadow-md transition-all flex items-center justify-between shadow-xs group cursor-pointer active:scale-[0.98]"
          >
            <div className="space-y-1">
              <span className="text-xs font-semibold uppercase tracking-wider text-gray-500 dark:text-green-200/70 block">
                Total Payable
              </span>
              <div className="text-xl sm:text-2xl font-black text-gray-900 dark:text-white tracking-tight">
                {statsLoading && totalPayable === null ? (
                  <div className="h-7 w-28 bg-gray-200 dark:bg-green-900/40 rounded-lg animate-pulse" />
                ) : statsError && totalPayable === null ? (
                  <span className="text-base font-semibold text-gray-400">Unavailable</span>
                ) : (
                  `₦${Number(totalPayable || 0).toLocaleString()}`
                )}
              </div>
              <span className="text-[11px] font-medium text-gray-400 dark:text-green-200/60 block">
                {statsLoading && totalPayable === null ? (
                  <div className="h-3 w-20 bg-gray-200 dark:bg-green-900/30 rounded mt-1 animate-pulse" />
                ) : statsError && totalPayable === null ? (
                  <span className="text-red-500 font-semibold">• Retry later</span>
                ) : Number(totalPayable || 0) > 0 ? (
                  <span className="text-amber-600 dark:text-amber-400 font-semibold">• Action required</span>
                ) : (
                  <span className="text-emerald-600 dark:text-emerald-400 font-semibold">• All dues cleared</span>
                )}
              </span>
            </div>
            <div className="w-12 h-12 rounded-xl bg-gray-50 dark:bg-[#041801] text-gray-700 dark:text-green-300 flex items-center justify-center shrink-0 border border-gray-200/60 dark:border-[#138601]/30 group-hover:scale-105 group-hover:bg-[#138601] group-hover:text-white transition-all shadow-2xs">
              <Coins className="w-6 h-6" />
            </div>
          </Link>

          {/* Card 2: Total Paid */}
          <Link
            to="/receipt"
            className="p-5 rounded-2xl bg-white dark:bg-[#083002] border border-gray-200/90 dark:border-[#138601]/30 hover:border-[#138601] dark:hover:border-[#4bd043] hover:shadow-md transition-all flex items-center justify-between shadow-xs group cursor-pointer active:scale-[0.98]"
          >
            <div className="space-y-1">
              <span className="text-xs font-semibold uppercase tracking-wider text-gray-500 dark:text-green-200/70 block">
                Total Paid
              </span>
              <div className="text-xl sm:text-2xl font-black text-gray-900 dark:text-white tracking-tight">
                {statsLoading && totalLifetimePayments === null ? (
                  <div className="h-7 w-28 bg-gray-200 dark:bg-green-900/40 rounded-lg animate-pulse" />
                ) : statsError && totalLifetimePayments === null ? (
                  <span className="text-base font-semibold text-gray-400">Unavailable</span>
                ) : (
                  `₦${Number(totalLifetimePayments || 0).toLocaleString()}`
                )}
              </div>
              <span className="text-[11px] font-medium text-gray-400 dark:text-green-200/60 block">
                {statsLoading && totalLifetimePayments === null ? (
                  <div className="h-3 w-20 bg-gray-200 dark:bg-green-900/30 rounded mt-1 animate-pulse" />
                ) : (
                  "Verified receipts"
                )}
              </span>
            </div>
            <div className="w-12 h-12 rounded-xl bg-gray-50 dark:bg-[#041801] text-gray-700 dark:text-green-300 flex items-center justify-center shrink-0 border border-gray-200/60 dark:border-[#138601]/30 group-hover:scale-105 group-hover:bg-[#138601] group-hover:text-white transition-all shadow-2xs">
              <Banknote className="w-6 h-6" />
            </div>
          </Link>

          {/* Card 3: Courses Registered */}
          <Link
            to="/courses"
            className="p-5 rounded-2xl bg-white dark:bg-[#083002] border border-gray-200/90 dark:border-[#138601]/30 hover:border-[#138601] dark:hover:border-[#4bd043] hover:shadow-md transition-all flex items-center justify-between shadow-xs group cursor-pointer active:scale-[0.98]"
          >
            <div className="space-y-1">
              <span className="text-xs font-semibold uppercase tracking-wider text-gray-500 dark:text-green-200/70 block">
                Courses Registered
              </span>
              <div className="text-base sm:text-lg font-bold text-gray-900 dark:text-white tracking-tight">
                {statsLoading && coursesCount === null ? (
                  <div className="h-6 w-32 bg-gray-200 dark:bg-green-900/40 rounded-lg animate-pulse" />
                ) : (
                  getCoursesCount()
                )}
              </div>
              <span className="text-[11px] font-medium text-gray-400 dark:text-green-200/60 block">
                Enrolled syllabus
              </span>
            </div>
            <div className="w-12 h-12 rounded-xl bg-gray-50 dark:bg-[#041801] text-gray-700 dark:text-green-300 flex items-center justify-center shrink-0 border border-gray-200/60 dark:border-[#138601]/30 group-hover:scale-105 group-hover:bg-[#138601] group-hover:text-white transition-all shadow-2xs">
              <BookOpen className="w-6 h-6" />
            </div>
          </Link>

          {/* Card 4: Academic Results */}
          <Link
            to="/results"
            className="p-5 rounded-2xl bg-white dark:bg-[#083002] border border-gray-200/90 dark:border-[#138601]/30 hover:border-[#138601] dark:hover:border-[#4bd043] hover:shadow-md transition-all flex items-center justify-between shadow-xs group cursor-pointer active:scale-[0.98]"
          >
            <div className="space-y-1">
              <span className="text-xs font-semibold uppercase tracking-wider text-gray-500 dark:text-green-200/70 block">
                My Academic Results
              </span>
              <div className="text-base sm:text-lg font-bold text-gray-900 dark:text-white tracking-tight">
                {statsLoading && resultsPublishedCount === null ? (
                  <div className="h-6 w-32 bg-gray-200 dark:bg-green-900/40 rounded-lg animate-pulse" />
                ) : (
                  getResultsCount()
                )}
              </div>
              <span className="text-[11px] font-medium text-gray-400 dark:text-green-200/60 block">
                Semester transcript
              </span>
            </div>
            <div className="w-12 h-12 rounded-xl bg-gray-50 dark:bg-[#041801] text-gray-700 dark:text-green-300 flex items-center justify-center shrink-0 border border-gray-200/60 dark:border-[#138601]/30 group-hover:scale-105 group-hover:bg-[#138601] group-hover:text-white transition-all shadow-2xs">
              <BarChart3 className="w-6 h-6" />
            </div>
          </Link>

        </div>



        {/* Assigned Courses & Quick Grade Entry */}
        <div className="rounded-2xl bg-white dark:bg-[#083002] border border-gray-200 dark:border-[#138601]/30 shadow-xs overflow-hidden">
          <div className="p-4 sm:p-5 border-b border-gray-100 dark:border-[#138601]/20 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-gray-50/60 dark:bg-[#041801]/40">
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-sm sm:text-base font-bold text-gray-900 dark:text-white">
                  My Assigned Courses & Grade Entry
                </h3>
                {cumulativeCgpaStats?.isCalculated && (
                  <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-green-50 dark:bg-[#138601]/25 text-[#138601] dark:text-[#4bd043] border border-[#138601]/25">
                    CGPA: {cumulativeCgpaStats.cgpaDisplay} / 5.00
                  </span>
                )}
              </div>
              <p className="text-xs text-gray-500 dark:text-green-200/75 mt-0.5">
                Courses assigned to your level. Select your received grade for each course to update your CGPA.
              </p>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <div className="inline-flex rounded-xl bg-gray-100 dark:bg-[#041801] p-1 border border-gray-200/70 dark:border-[#138601]/25">
                <button
                  type="button"
                  onClick={() => setSelectedCourseLevelFilter('current')}
                  className={`px-3 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    selectedCourseLevelFilter === 'current'
                      ? 'bg-white dark:bg-[#138601] text-gray-900 dark:text-white shadow-2xs'
                      : 'text-gray-600 dark:text-green-200/70 hover:text-gray-900 dark:hover:text-white'
                  }`}
                >
                  {studentLevelNum} Level
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedCourseLevelFilter('all')}
                  className={`px-3 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    selectedCourseLevelFilter === 'all'
                      ? 'bg-white dark:bg-[#138601] text-gray-900 dark:text-white shadow-2xs'
                      : 'text-gray-600 dark:text-green-200/70 hover:text-gray-900 dark:hover:text-white'
                  }`}
                >
                  All Reached Levels
                </button>
              </div>

              <div className="inline-flex rounded-xl bg-gray-100 dark:bg-[#041801] p-1 border border-gray-200/70 dark:border-[#138601]/25">
                {[
                  { id: 'all', label: 'All Sem' },
                  { id: 'First Semester', label: '1st Sem' },
                  { id: 'Second Semester', label: '2nd Sem' }
                ].map((semOpt) => (
                  <button
                    key={semOpt.id}
                    type="button"
                    onClick={() => setSelectedCourseSemesterFilter(semOpt.id)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                      selectedCourseSemesterFilter === semOpt.id
                        ? 'bg-white dark:bg-[#138601] text-gray-900 dark:text-white shadow-2xs'
                        : 'text-gray-600 dark:text-green-200/70 hover:text-gray-900 dark:hover:text-white'
                    }`}
                  >
                    {semOpt.label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={handleOpenAddCourseModal}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold text-white bg-[#138601] hover:bg-[#0f6c01] transition-colors cursor-pointer shadow-xs"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Course</span>
              </button>

              <Link
                to="/results"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold text-[#138601] dark:text-[#4bd043] bg-green-50 dark:bg-[#138601]/20 hover:bg-green-100 dark:hover:bg-[#138601]/30 border border-[#138601]/20 transition-colors"
              >
                <span>Full CGPA View</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>

          {gradeSaveFeedback && (
            <div className={`px-4 py-2 text-xs font-medium flex items-center gap-2 border-b ${
              gradeSaveFeedback.type === 'error'
                ? 'bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300 border-red-200 dark:border-red-900/40'
                : 'bg-green-50 dark:bg-[#138601]/20 text-[#138601] dark:text-[#4bd043] border-green-200 dark:border-[#138601]/30'
            }`}>
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              <span>{gradeSaveFeedback.text}</span>
            </div>
          )}

          {coursesLoading ? (
            <div className="p-6 space-y-3">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-12 bg-gray-100 dark:bg-green-900/20 rounded-xl animate-pulse" />
              ))}
            </div>
          ) : visibleDashboardCourses.length === 0 ? (
            <div className="p-8 text-center space-y-3">
              <BookOpen className="w-8 h-8 mx-auto text-gray-300 dark:text-green-800" />
              <p className="text-sm font-semibold text-gray-700 dark:text-green-100">
                No courses found for this level/semester yet
              </p>
              <p className="text-xs text-gray-500 dark:text-green-200/70 max-w-md mx-auto">
                Department courses appear here automatically, or you can add a course to your profile for this level and semester.
              </p>
              <button
                type="button"
                onClick={handleOpenAddCourseModal}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold text-white bg-[#138601] hover:bg-[#0f6c01] transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Course</span>
              </button>
            </div>
          ) : (
            <div className="divide-y divide-gray-100 dark:divide-[#138601]/20">
              {visibleDashboardCourses.map((c) => {
                const courseKey = `${c.id || c.code}__${c.termLevel}__${c.termSession}__${c.termSemester}`;
                const isSavingThis = savingCourseKey === courseKey;
                return (
                  <div
                    key={courseKey}
                    className="px-4 sm:px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-gray-50/70 dark:hover:bg-[#041801]/40 transition-colors"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono text-xs font-bold px-2 py-0.5 rounded-md bg-gray-100 dark:bg-[#041801] text-gray-900 dark:text-[#4bd043] border border-gray-200 dark:border-[#138601]/30">
                          {c.code}
                        </span>
                        <span className="text-sm font-semibold text-gray-900 dark:text-white truncate">
                          {c.title}
                        </span>
                        {c.isCustomCourse && (
                          <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800/40">
                            Added by You
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2 text-[11px] text-gray-500 dark:text-green-200/70 flex-wrap">
                        <span>{c.termLevel}</span>
                        <span>•</span>
                        <span>{c.termSemester}</span>
                        <span>•</span>
                        <span>{c.credit_units} Units</span>
                        {c.score !== '' && c.score !== null && (
                          <>
                            <span>•</span>
                            <span className="font-medium text-gray-700 dark:text-green-200">Score: {c.score}%</span>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {c.isSaved && (
                        <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-green-50 dark:bg-[#138601]/20 text-[#138601] dark:text-[#4bd043] border border-[#138601]/20">
                          Saved: {c.grade}
                        </span>
                      )}
                      <select
                        aria-label={`Select grade for ${c.code}`}
                        value={c.grade || ''}
                        disabled={isSavingThis}
                        onChange={(e) => handleQuickGradeChange(c, e.target.value)}
                        className="px-3 py-1.5 rounded-xl text-xs font-semibold border border-gray-200 dark:border-[#138601]/40 bg-white dark:bg-[#041801] text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#138601] cursor-pointer disabled:opacity-50"
                      >
                        <option value="" disabled>
                          {isSavingThis ? 'Saving...' : 'Enter Grade'}
                        </option>
                        {SUPPORTED_LETTER_GRADES.map((g) => (
                          <option key={g} value={g}>
                            Grade {g}
                          </option>
                        ))}
                      </select>
                      {c.isCustomCourse && (
                        <>
                          <button
                            type="button"
                            onClick={() => handleOpenEditCourseModal(c)}
                            title="Edit course"
                            className="p-1.5 rounded-lg text-gray-500 hover:text-[#138601] hover:bg-green-50 dark:hover:bg-[#041801] transition-colors cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteCustomCourse(c)}
                            disabled={isSavingThis}
                            title="Remove course"
                            className="p-1.5 rounded-lg text-gray-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors cursor-pointer disabled:opacity-50"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Quick Student Actions */}
        <div className="space-y-3">
          <h3 className="text-xs sm:text-sm font-bold text-gray-900 dark:text-white">Quick Student Actions</h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            <Link
              to="/dues"
              className="flex items-center justify-between p-4 rounded-xl bg-white dark:bg-[#083002] border border-gray-200 dark:border-[#138601]/30 hover:border-[#138601] dark:hover:border-[#138601] transition-all group shadow-xs"
            >
              <div className="flex items-center space-x-3">
                <div className="w-10 h-10 rounded-xl bg-gray-100 dark:bg-[#041801] flex items-center justify-center text-gray-700 dark:text-[#4bd043] group-hover:bg-[#138601] group-hover:text-white transition-colors shrink-0">
                  <CreditCard className="w-4.5 h-4.5" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h4 className="text-xs sm:text-sm font-semibold text-gray-900 dark:text-white">Dues Clearance Receipt</h4>
                    <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-md border inline-flex items-center gap-1 ${
                      statsLoading && totalPayable === null
                        ? 'bg-gray-100 text-gray-500 border-gray-200 dark:bg-gray-800 dark:text-gray-400 dark:border-gray-700'
                        : isPaid
                        ? 'bg-green-50 text-[#138601] border-green-200 dark:bg-[#041801] dark:text-[#4bd043] dark:border-[#138601]/30'
                        : 'bg-gray-100 text-gray-700 border border-gray-200 dark:bg-gray-800 dark:text-gray-300 dark:border-gray-700'
                    }`}>
                      {statsLoading && totalPayable === null ? (
                        'Verifying...'
                      ) : isPaid ? (
                        <>
                          <BadgeCheck className="w-3 h-3 text-[#138601] dark:text-[#4bd043]" />
                          <span>Cleared</span>
                        </>
                      ) : (
                        'Pending'
                      )}
                    </span>
                  </div>
                  <p className="text-[11px] sm:text-xs text-gray-500 dark:text-green-200/80 font-normal mt-0.5">
                    {statsLoading && totalPayable === null ? 'Checking clearance status...' : isPaid ? 'View verified electronic receipt' : 'Clearance required • Pay dues'}
                  </p>
                </div>
              </div>
              <ArrowUpRight className="w-4 h-4 text-gray-400 group-hover:text-[#138601] dark:group-hover:text-[#4bd043] transition-colors shrink-0" />
            </Link>

            <Link
              to="/id-card"
              className="flex items-center justify-between p-4 rounded-xl bg-gray-50/70 dark:bg-[#083002]/90 border border-gray-200 dark:border-[#138601]/30 hover:border-[#138601] dark:hover:border-[#138601] transition-all group shadow-xs"
            >
              <div className="flex items-center space-x-3">
                <div className="w-10 h-10 rounded-xl bg-white dark:bg-[#041801] flex items-center justify-center text-gray-700 dark:text-[#4bd043] group-hover:bg-[#138601] group-hover:text-white transition-colors shrink-0 border border-gray-200/60 dark:border-[#138601]/20">
                  <User className="w-4.5 h-4.5" />
                </div>
                <div>
                  <h4 className="text-xs sm:text-sm font-semibold text-gray-900 dark:text-white">Official Student ID Card</h4>
                  <p className="text-[11px] sm:text-xs text-gray-500 dark:text-green-200/80 font-normal mt-0.5">Generate & print digital identity card</p>
                </div>
              </div>
              <ArrowUpRight className="w-4 h-4 text-gray-400 group-hover:text-[#138601] dark:group-hover:text-[#4bd043] transition-colors shrink-0" />
            </Link>

            <Link
              to="/results"
              className="flex items-center justify-between p-4 rounded-xl bg-white dark:bg-[#083002] border border-gray-200 dark:border-[#138601]/30 hover:border-[#138601] dark:hover:border-[#138601] transition-all group shadow-xs"
            >
              <div className="flex items-center space-x-3">
                <div className="w-10 h-10 rounded-xl bg-gray-100 dark:bg-[#041801] flex items-center justify-center text-gray-700 dark:text-[#4bd043] group-hover:bg-[#138601] group-hover:text-white transition-colors shrink-0">
                  <GraduationCap className="w-4.5 h-4.5" />
                </div>
                <div>
                  <h4 className="text-xs sm:text-sm font-semibold text-gray-900 dark:text-white">Check Semester Results</h4>
                  <p className="text-[11px] sm:text-xs text-gray-500 dark:text-green-200/80 font-normal mt-0.5">View GP transcript breakdown</p>
                </div>
              </div>
              <ArrowUpRight className="w-4 h-4 text-gray-400 group-hover:text-[#138601] dark:group-hover:text-[#4bd043] transition-colors shrink-0" />
            </Link>

            <Link
              to="/courses"
              className="flex items-center justify-between p-4 rounded-xl bg-gray-50/70 dark:bg-[#083002]/90 border border-gray-200 dark:border-[#138601]/30 hover:border-[#138601] dark:hover:border-[#138601] transition-all group shadow-xs"
            >
              <div className="flex items-center space-x-3">
                <div className="w-10 h-10 rounded-xl bg-white dark:bg-[#041801] flex items-center justify-center text-gray-700 dark:text-[#4bd043] group-hover:bg-[#138601] group-hover:text-white transition-colors shrink-0 border border-gray-200/60 dark:border-[#138601]/20">
                  <BookOpen className="w-4.5 h-4.5" />
                </div>
                <div>
                  <h4 className="text-xs sm:text-sm font-semibold text-gray-900 dark:text-white">Registered Courses</h4>
                  <p className="text-[11px] sm:text-xs text-gray-500 dark:text-green-200/80 font-normal mt-0.5">Curriculum syllabus, modules & lecturers</p>
                </div>
              </div>
              <ArrowUpRight className="w-4 h-4 text-gray-400 group-hover:text-[#138601] dark:group-hover:text-[#4bd043] transition-colors shrink-0" />
            </Link>

            <Link
              to="/profile"
              className="flex items-center justify-between p-4 rounded-xl bg-white dark:bg-[#083002] border border-gray-200 dark:border-[#138601]/30 hover:border-[#138601] dark:hover:border-[#138601] transition-all group shadow-xs"
            >
              <div className="flex items-center space-x-3">
                <div className="w-10 h-10 rounded-xl bg-gray-100 dark:bg-[#041801] flex items-center justify-center text-gray-700 dark:text-[#4bd043] group-hover:bg-[#138601] group-hover:text-white transition-colors shrink-0">
                  <User className="w-4.5 h-4.5" />
                </div>
                <div>
                  <h4 className="text-xs sm:text-sm font-semibold text-gray-900 dark:text-white">Student Profile</h4>
                  <p className="text-[11px] sm:text-xs text-gray-500 dark:text-green-200/80 font-normal mt-0.5">View and update bio & academic info</p>
                </div>
              </div>
              <ArrowUpRight className="w-4 h-4 text-gray-400 group-hover:text-[#138601] dark:group-hover:text-[#4bd043] transition-colors shrink-0" />
            </Link>

            <Link
              to="/notices"
              className="flex items-center justify-between p-4 rounded-xl bg-gray-50/70 dark:bg-[#083002]/90 border border-gray-200 dark:border-[#138601]/30 hover:border-[#138601] dark:hover:border-[#138601] transition-all group shadow-xs"
            >
              <div className="flex items-center space-x-3">
                <div className="w-10 h-10 rounded-xl bg-white dark:bg-[#041801] flex items-center justify-center text-gray-700 dark:text-[#4bd043] group-hover:bg-[#138601] group-hover:text-white transition-colors shrink-0 border border-gray-200/60 dark:border-[#138601]/20">
                  <Bell className="w-4.5 h-4.5" />
                </div>
                <div>
                  <h4 className="text-xs sm:text-sm font-semibold text-gray-900 dark:text-white">Academic Bulletin & Notices</h4>
                  <p className="text-[11px] sm:text-xs text-gray-500 dark:text-green-200/80 font-normal mt-0.5">Read official circulars & directives</p>
                </div>
              </div>
              <ArrowUpRight className="w-4 h-4 text-gray-400 group-hover:text-[#138601] dark:group-hover:text-[#4bd043] transition-colors shrink-0" />
            </Link>

            <Link
              to="/events"
              className="flex items-center justify-between p-4 rounded-xl bg-white dark:bg-[#083002] border border-gray-200 dark:border-[#138601]/30 hover:border-[#138601] dark:hover:border-[#138601] transition-all group shadow-xs"
            >
              <div className="flex items-center space-x-3">
                <div className="w-10 h-10 rounded-xl bg-gray-100 dark:bg-[#041801] flex items-center justify-center text-gray-700 dark:text-[#4bd043] group-hover:bg-[#138601] group-hover:text-white transition-colors shrink-0">
                  <Calendar className="w-4.5 h-4.5" />
                </div>
                <div>
                  <h4 className="text-xs sm:text-sm font-semibold text-gray-900 dark:text-white">Department Events & Summits</h4>
                  <p className="text-[11px] sm:text-xs text-gray-500 dark:text-green-200/80 font-normal mt-0.5">Workshops, hackathons & symposiums</p>
                </div>
              </div>
              <ArrowUpRight className="w-4 h-4 text-gray-400 group-hover:text-[#138601] dark:group-hover:text-[#4bd043] transition-colors shrink-0" />
            </Link>
          </div>
        </div>

        {/* Live Synchronized Events Section - Upcoming Events Only */}
        <section id="events-section" className="pt-2">
          <PortalEventsSection
            limit={6}
            onlyUpcoming={true}
            showFilters={false}
            showViewAllLink={true}
            viewAllTo="/events"
            title="Upcoming Department Events"
            subtitle="Conferences, tech workshops, hackathons & student summits"
          />
        </section>

        {/* Feedback / Appraisal Banner (Moved to the bottom after everything) */}
        <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#083002] border border-gray-200 dark:border-[#138601]/30 flex items-start gap-3.5 shadow-xs">
          <div className="w-5 h-5 rounded-full bg-[#138601] flex items-center justify-center text-white shrink-0 mt-0.5">
            <Info className="w-3.5 h-3.5" />
          </div>
          <div className="space-y-1">
            <h3 className="text-sm sm:text-base font-bold text-gray-900 dark:text-white">
              We would love to hear from you!
            </h3>
            <p className="text-xs sm:text-sm text-gray-600 dark:text-green-100 font-normal">
              Please take a moment to complete this short appraisal to help us enhance our learning environment.
            </p>
            <a
              href="https://docs.google.com/forms/d/e/1FAIpQLSdboB_xQGvHB9GJfFyj2JOHzQAYwRp3-RCFv5nJ7yP2_YPCcQ/viewform?usp=header"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-[#138601] dark:text-[#4bd043] hover:underline pt-0.5 cursor-pointer"
            >
              <span>Start Your Appraisal</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        </div>
      </div>

      {/* Add / Edit Course Modal (Saved to Student Profile) */}
      {isCourseModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          data-lenis-prevent
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="bg-white dark:bg-[#083002] border border-gray-200 dark:border-[#138601]/40 rounded-2xl w-full max-w-md shadow-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-gray-100 dark:border-[#138601]/25 flex items-center justify-between bg-gray-50/70 dark:bg-[#041801]/60">
              <div>
                <h3 className="text-sm sm:text-base font-bold text-gray-900 dark:text-white">
                  {editingCourseEntry ? `Edit Course (${editingCourseEntry.code})` : 'Add Course to Your Profile'}
                </h3>
                <p className="text-[11px] text-gray-500 dark:text-green-200/70">
                  Saved specifically to your selected level and semester.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsCourseModalOpen(false)}
                className="p-1.5 rounded-lg text-gray-400 hover:text-gray-700 dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveModalCourse} className="p-5 space-y-4">
              {courseFormError && (
                <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/40 text-xs text-red-700 dark:text-red-300 font-medium">
                  {courseFormError}
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-gray-600 dark:text-green-200/80 mb-1">
                    Course Code *
                  </label>
                  <input
                    type="text"
                    required
                    value={courseForm.code}
                    onChange={(e) => setCourseForm((prev) => ({ ...prev, code: e.target.value.toUpperCase() }))}
                    placeholder="e.g. CSC 201"
                    className="w-full px-3 py-2 text-xs rounded-xl border border-gray-200 dark:border-[#138601]/35 bg-gray-50 dark:bg-[#041801] text-gray-900 dark:text-white font-mono focus:outline-none focus:ring-2 focus:ring-[#138601]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-gray-600 dark:text-green-200/80 mb-1">
                    Credit Units *
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={10}
                    required
                    value={courseForm.credit_units}
                    onChange={(e) => setCourseForm((prev) => ({ ...prev, credit_units: Number(e.target.value) || 1 }))}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-gray-200 dark:border-[#138601]/35 bg-gray-50 dark:bg-[#041801] text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#138601]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-gray-600 dark:text-green-200/80 mb-1">
                  Course Title *
                </label>
                <input
                  type="text"
                  required
                  value={courseForm.title}
                  onChange={(e) => setCourseForm((prev) => ({ ...prev, title: e.target.value }))}
                  placeholder="e.g. Computer Programming I"
                  className="w-full px-3 py-2 text-xs rounded-xl border border-gray-200 dark:border-[#138601]/35 bg-gray-50 dark:bg-[#041801] text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#138601]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-gray-600 dark:text-green-200/80 mb-1">
                    Academic Level *
                  </label>
                  <select
                    value={courseForm.level}
                    onChange={(e) => setCourseForm((prev) => ({ ...prev, level: e.target.value }))}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-gray-200 dark:border-[#138601]/35 bg-gray-50 dark:bg-[#041801] text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#138601] cursor-pointer"
                  >
                    {Array.from(new Set(eligibleRecords.map((r) => r.level))).map((lvl) => (
                      <option key={lvl} value={lvl}>
                        {lvl}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-gray-600 dark:text-green-200/80 mb-1">
                    Semester *
                  </label>
                  <select
                    value={courseForm.semester}
                    onChange={(e) => setCourseForm((prev) => ({ ...prev, semester: e.target.value }))}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-gray-200 dark:border-[#138601]/35 bg-gray-50 dark:bg-[#041801] text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#138601] cursor-pointer"
                  >
                    <option value="First Semester">First Semester</option>
                    <option value="Second Semester">Second Semester</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-gray-600 dark:text-green-200/80 mb-1">
                  Grade *
                </label>
                <select
                  value={courseForm.grade}
                  onChange={(e) => setCourseForm((prev) => ({ ...prev, grade: e.target.value }))}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-gray-200 dark:border-[#138601]/35 bg-gray-50 dark:bg-[#041801] text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#138601] cursor-pointer"
                >
                  {SUPPORTED_LETTER_GRADES.map((g) => (
                    <option key={g} value={g}>
                      Grade {g}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setIsCourseModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-gray-600 dark:text-green-200/80 hover:bg-gray-100 dark:hover:bg-[#041801] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingModalCourse}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold text-white bg-[#138601] hover:bg-[#0f6c01] disabled:opacity-50 cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{isSavingModalCourse ? 'Saving...' : editingCourseEntry ? 'Save Changes' : 'Save to Profile'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </PortalLayout>
  );
};

export default Dashboard;
