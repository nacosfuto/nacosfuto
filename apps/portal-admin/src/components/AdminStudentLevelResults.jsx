import React, { useState, useMemo, useEffect } from 'react';
import {
  ArrowLeft,
  BookOpen,
  ChevronRight,
  Save,
  Loader,
  Trash2,
  CheckCircle2,
  GraduationCap,
  Layers
} from 'lucide-react';
import {
  adminSaveSingleResult,
  calculateFutoGrade
} from '@nacos/supabase';
import {
  calculateSemesterGPA,
  letterGradeToPoint,
  scoreToGrade,
  SUPPORTED_LETTER_GRADES
} from '@nacos/config/grading';
import { getActiveAcademicSession } from '@nacos/config/academic';
import { canAccessLevel } from '@nacos/auth';

const SEMESTERS = ['1st Semester', '2nd Semester'];

function normalizeSemesterLabel(raw) {
  const s = String(raw || '').toLowerCase();
  if (s.includes('2nd') || s.includes('second') || s.includes('rain')) {
    return '2nd Semester';
  }
  return '1st Semester';
}

function getCourseNumericLevel(course) {
  if (course?.numericLevel) return Number(course.numericLevel);
  const match = String(course?.level || '').match(/(\d{3})/);
  return match ? parseInt(match[1], 10) : 100;
}

function deriveSessionForLevel(levelNum, student) {
  const activeSess = getActiveAcademicSession() || '2026/2027';
  const entryYear = Number(student?.admissionYear);
  if (entryYear && entryYear >= 2000 && entryYear <= 2100) {
    const offset = Math.max(0, Math.round(levelNum / 100) - 1);
    const startYear = entryYear + offset;
    return `${startYear}/${startYear + 1}`;
  }
  return activeSess;
}

function splitScoreToTestAndExam(rawScore) {
  const clamped = Math.min(100, Math.max(0, Math.round(Number(rawScore) || 0)));
  const exam = Math.min(60, clamped);
  const test = Math.max(0, clamped - exam);
  return { test, exam, score: clamped };
}

function buildRowKey(levelNum, semesterLabel, courseCode) {
  return `${levelNum}__${semesterLabel}__${String(courseCode || '').trim().toUpperCase()}`;
}

export default function AdminStudentLevelResults({
  student,
  courses = [],
  adminSession,
  onSaved,
  onDeleteResult,
  showToast
}) {
  const [activeLevel, setActiveLevel] = useState(null); // e.g. 100, 200, 300, ...
  const [activeSemesterTab, setActiveSemesterTab] = useState('All'); // 'All' | '1st Semester' | '2nd Semester'
  const [drafts, setDrafts] = useState({});
  const [isSavingAll, setIsSavingAll] = useState(false);

  // Reset level selection & drafts when switching to a different student
  useEffect(() => {
    setActiveLevel(null);
    setActiveSemesterTab('All');
    setDrafts({});
  }, [student?.matric_number]);

  // Determine all levels to display (100L up to student's current level + any level with existing grades)
  const levelNumbers = useMemo(() => {
    const maxReached = student?.isGraduated
      ? 500
      : Math.min(500, Math.max(100, Number(student?.numericLevel) || 100));

    const set = new Set();
    for (let lvl = 100; lvl <= maxReached; lvl += 100) {
      if (canAccessLevel(adminSession, lvl)) {
        set.add(lvl);
      }
    }
    (student?.results || []).forEach((r) => {
      const rLvl = Math.min(500, Math.max(100, Math.round((Number(r.level) || 100) / 100) * 100));
      if (canAccessLevel(adminSession, rLvl)) {
        set.add(rLvl);
      }
    });

    if (set.size === 0) {
      set.add(100);
    }

    return Array.from(set).sort((a, b) => a - b);
  }, [student, adminSession]);

  // Build structured Level -> Semesters -> Merged Courses (catalogue + saved results + drafts)
  const levelsData = useMemo(() => {
    const existingResults = student?.results || [];

    return levelNumbers.map((lvlNum) => {
      const defaultSession = deriveSessionForLevel(lvlNum, student);

      const semesters = SEMESTERS.map((semLabel) => {
        // 1. Official catalogue courses for this level & semester
        const catalogueCourses = courses.filter((c) => {
          const cLvl = getCourseNumericLevel(c);
          const cSem = normalizeSemesterLabel(c.semester);
          return cLvl === lvlNum && cSem === semLabel;
        });

        // 2. Existing saved results for this student in this level & semester
        const savedInSem = existingResults.filter((r) => {
          const rLvl = Number(r.level) || 100;
          const rSem = normalizeSemesterLabel(r.semester);
          return rLvl === lvlNum && rSem === semLabel;
        });

        const savedByCode = new Map();
        savedInSem.forEach((r) => {
          const code = String(r.course_code || '').trim().toUpperCase();
          if (code && !savedByCode.has(code)) {
            savedByCode.set(code, r);
          }
        });

        const resolvedSession = savedInSem[0]?.session || defaultSession;
        const mergedRows = [];
        const seenCodes = new Set();

        const makeRow = (code, title, units, savedRecord) => {
          const cleanCode = String(code || '').trim().toUpperCase();
          const rowKey = buildRowKey(lvlNum, semLabel, cleanCode);
          const draft = drafts[rowKey];

          const isSavedGradeOnly = savedRecord
            ? savedRecord.entry_mode === 'grade' ||
              (savedRecord.score == null && savedRecord.test == null && savedRecord.exam == null)
            : false;

          const entryMode = draft?.entryMode ?? (isSavedGradeOnly ? 'grade' : 'score');

          let rawScore = '';
          let grade = '';
          let gradePoint = null;
          let qualityPoints = null;
          let scoreError = '';

          if (draft) {
            if (entryMode === 'score') {
              rawScore = draft.score ?? '';
              if (rawScore !== '' && rawScore !== null && rawScore !== undefined) {
                const num = Number(rawScore);
                if (Number.isNaN(num) || num < 0 || num > 100) {
                  scoreError = '0–100 only';
                } else {
                  const res = scoreToGrade(num);
                  grade = res?.grade || '';
                  gradePoint = res?.point ?? null;
                  qualityPoints = gradePoint !== null ? Number((gradePoint * units).toFixed(2)) : null;
                }
              }
            } else {
              grade = draft.grade || '';
              if (grade) {
                gradePoint = letterGradeToPoint(grade);
                qualityPoints = gradePoint !== null ? Number((gradePoint * units).toFixed(2)) : null;
              }
            }
          } else if (savedRecord) {
            if (entryMode === 'score') {
              rawScore = savedRecord.score ?? '';
              grade = savedRecord.grade || '';
              gradePoint = savedRecord.grade_point ?? letterGradeToPoint(grade);
              qualityPoints =
                savedRecord.gp ??
                savedRecord.quality_points ??
                (gradePoint !== null ? Number((gradePoint * units).toFixed(2)) : null);
            } else {
              grade = savedRecord.grade || '';
              gradePoint = savedRecord.grade_point ?? letterGradeToPoint(grade);
              qualityPoints =
                savedRecord.gp ??
                savedRecord.quality_points ??
                (gradePoint !== null ? Number((gradePoint * units).toFixed(2)) : null);
            }
          }

          return {
            rowKey,
            code: cleanCode,
            title: title || cleanCode,
            units: Number(units) || 3,
            level: lvlNum,
            semester: semLabel,
            session: savedRecord?.session || resolvedSession,
            savedRecord: savedRecord || null,
            entryMode,
            score: rawScore,
            grade,
            gradePoint,
            qualityPoints,
            scoreError,
            isDirty: Boolean(draft),
            isGraded: Boolean(grade)
          };
        };

        // Add official catalogue courses first
        catalogueCourses.forEach((c) => {
          const code = String(c.code || '').trim().toUpperCase();
          if (!code || seenCodes.has(code)) return;
          seenCodes.add(code);
          const saved = savedByCode.get(code) || null;
          mergedRows.push(
            makeRow(
              code,
              c.title || saved?.course_title || code,
              c.units || c.credit_units || saved?.units || 3,
              saved
            )
          );
        });

        // Append any extra/custom saved results not present in the catalogue
        savedInSem.forEach((r) => {
          const code = String(r.course_code || '').trim().toUpperCase();
          if (!code || seenCodes.has(code)) return;
          seenCodes.add(code);
          mergedRows.push(
            makeRow(code, r.course_title || code, r.units || r.credit_units || 3, r)
          );
        });

        mergedRows.sort((a, b) => a.code.localeCompare(b.code));

        const gradedRows = mergedRows.filter((r) => r.isGraded);
        const gpaSummary = calculateSemesterGPA(
          gradedRows.map((r) => ({
            units: r.units,
            credit_units: r.units,
            grade: r.grade,
            score: r.entryMode === 'score' && r.score !== '' ? Number(r.score) : null
          }))
        );

        const dirtyCount = mergedRows.filter((r) => r.isDirty).length;

        return {
          key: `${lvlNum}__${semLabel}`,
          level: lvlNum,
          semester: semLabel,
          shortLabel: semLabel === '1st Semester' ? '1st Semester (Harmattan)' : '2nd Semester (Rain)',
          session: resolvedSession,
          rows: mergedRows,
          totalCourses: mergedRows.length,
          gradedCourses: gradedRows.length,
          dirtyCount,
          gpa: gpaSummary.gpa,
          formattedGpa: gpaSummary.gpa !== null ? gpaSummary.gpa.toFixed(2) : null,
          totalUnits: gpaSummary.totalGradedUnits,
          totalQualityPoints: gpaSummary.totalQualityPoints
        };
      });

      const totalCourses = semesters.reduce((sum, s) => sum + s.totalCourses, 0);
      const gradedCourses = semesters.reduce((sum, s) => sum + s.gradedCourses, 0);
      const dirtyCount = semesters.reduce((sum, s) => sum + s.dirtyCount, 0);

      return {
        level: lvlNum,
        levelLabel: `${lvlNum} Level`,
        session: semesters[0]?.session || defaultSession,
        semesters,
        totalCourses,
        gradedCourses,
        dirtyCount
      };
    });
  }, [levelNumbers, courses, student, drafts]);

  const activeLevelObj = useMemo(
    () => levelsData.find((l) => l.level === activeLevel) || null,
    [levelsData, activeLevel]
  );

  // Inline editing handlers
  const handleModeSwitch = (row, targetMode) => {
    setDrafts((prev) => ({
      ...prev,
      [row.rowKey]: {
        entryMode: targetMode,
        score: targetMode === 'score' ? (row.score !== '' ? row.score : '') : '',
        grade: targetMode === 'grade' ? (row.grade || '') : ''
      }
    }));
  };

  const handleScoreChange = (row, value) => {
    setDrafts((prev) => ({
      ...prev,
      [row.rowKey]: {
        entryMode: 'score',
        score: value,
        grade: ''
      }
    }));
  };

  const handleGradeChange = (row, value) => {
    setDrafts((prev) => ({
      ...prev,
      [row.rowKey]: {
        entryMode: 'grade',
        score: '',
        grade: value
      }
    }));
  };

  // Save all dirty rows for a given list of rows (either a single semester or the full active level)
  const handleSaveRows = async (rowsToSave, scopeLabel) => {
    const dirtyRows = rowsToSave.filter((r) => r.isDirty);
    if (dirtyRows.length === 0) {
      showToast?.('No unsaved changes to save.', 'success');
      return;
    }

    const invalidRow = dirtyRows.find((r) => r.scoreError);
    if (invalidRow) {
      showToast?.(`Invalid score for ${invalidRow.code}: please enter a number between 0 and 100.`, 'error');
      return;
    }

    const validRows = dirtyRows.filter((r) => {
      if (r.entryMode === 'score') return r.score !== '' && r.score !== null && r.score !== undefined;
      return Boolean(r.grade);
    });

    if (validRows.length === 0) {
      showToast?.('Enter a score (0–100) or select a grade before saving.', 'error');
      return;
    }

    setIsSavingAll(true);
    try {
      for (const row of validRows) {
        const basePayload = {
          id: row.savedRecord?.id,
          matric_number: student.matric_number,
          student_name: student.student_name,
          course_code: row.code,
          course_title: row.title,
          units: row.units,
          level: row.level,
          semester: row.semester,
          session: row.session,
          entry_mode: row.entryMode
        };

        if (row.entryMode === 'grade') {
          await adminSaveSingleResult({
            ...basePayload,
            grade: row.grade
          });
        } else {
          const { test, exam } = splitScoreToTestAndExam(row.score);
          const calc = calculateFutoGrade(test, exam, row.units);
          await adminSaveSingleResult({
            ...basePayload,
            test: calc.test,
            exam: calc.exam,
            grade: calc.grade
          });
        }
      }

      // Clear saved draft keys
      setDrafts((prev) => {
        const next = { ...prev };
        validRows.forEach((r) => {
          delete next[r.rowKey];
        });
        return next;
      });

      showToast?.(`Saved ${validRows.length} course ${validRows.length === 1 ? 'grade' : 'grades'} for ${scopeLabel}!`);
      await onSaved?.();
    } catch (err) {
      showToast?.(err?.message || 'Failed to save grades.', 'error');
    } finally {
      setIsSavingAll(false);
    }
  };

  // =========================================================================
  // SUB-VIEW A: LEVELS OVERVIEW (Matches Student Portal /results Overview)
  // =========================================================================
  if (!activeLevelObj) {
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-sm sm:text-base font-extrabold text-gray-900 dark:text-white flex items-center gap-2">
              <Layers className="w-4 h-4 text-[#138601] dark:text-[#4bd043]" />
              <span>Academic Results by Level</span>
            </h3>
            <p className="text-xs text-gray-500 dark:text-green-200/75 mt-0.5">
              Select a level or semester below to view and enter course results just like the student portal view.
            </p>
          </div>
        </div>

        <div className="space-y-4">
          {levelsData.map((lvl) => (
            <div
              key={lvl.level}
              className="bg-white dark:bg-[#083002] rounded-xl border border-gray-200 dark:border-[#138601]/30 shadow-xs overflow-hidden"
            >
              {/* Level Header Bar */}
              <div
                onClick={() => {
                  setActiveLevel(lvl.level);
                  setActiveSemesterTab('All');
                }}
                className="px-5 py-3.5 bg-gray-50/90 dark:bg-[#041801]/80 border-b border-gray-200 dark:border-[#138601]/20 flex flex-col sm:flex-row sm:items-center justify-between gap-2 cursor-pointer hover:bg-emerald-50/40 dark:hover:bg-[#062602] transition-colors"
              >
                <div className="flex items-center gap-2.5">
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#138601] text-white font-bold text-xs">
                    <GraduationCap className="w-3.5 h-3.5" />
                    {lvl.levelLabel}
                  </span>
                  <span className="text-xs font-mono font-semibold text-gray-600 dark:text-green-200/80">
                    {lvl.session} Session
                  </span>
                  <span className="text-[11px] font-semibold text-gray-500 dark:text-green-200/60">
                    • {lvl.gradedCourses} / {lvl.totalCourses} Courses Graded
                  </span>
                </div>

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setActiveLevel(lvl.level);
                    setActiveSemesterTab('All');
                  }}
                  className="inline-flex items-center gap-1 text-xs font-bold text-[#138601] dark:text-[#4bd043] hover:underline cursor-pointer self-start sm:self-auto"
                >
                  <span>Open {lvl.levelLabel}</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* 1st & 2nd Semester Rows Table (Exact Student Portal Overview Layout) */}
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs" style={{ minWidth: '620px' }}>
                  <thead className="bg-gray-50/40 dark:bg-[#041801]/40 text-gray-500 dark:text-green-200/70 font-semibold border-b border-gray-100 dark:border-[#138601]/15 uppercase tracking-wider text-[10px]">
                    <tr>
                      <th className="py-2.5 px-4">Academic Session</th>
                      <th className="py-2.5 px-4">Level</th>
                      <th className="py-2.5 px-4">Semester</th>
                      <th className="py-2.5 px-4 text-center">Courses Graded</th>
                      <th className="py-2.5 px-4 text-center">Semester GPA</th>
                      <th className="py-2.5 px-4 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100 dark:divide-[#138601]/15">
                    {lvl.semesters.map((sem) => {
                      const isComplete = sem.totalCourses > 0 && sem.gradedCourses === sem.totalCourses;
                      const progressPct = sem.totalCourses > 0 ? (sem.gradedCourses / sem.totalCourses) * 100 : 0;

                      return (
                        <tr
                          key={sem.key}
                          onClick={() => {
                            setActiveLevel(lvl.level);
                            setActiveSemesterTab(sem.semester);
                          }}
                          className="hover:bg-gray-50/70 dark:hover:bg-[#062602]/60 transition-colors cursor-pointer"
                        >
                          <td className="py-3.5 px-4 font-semibold text-gray-900 dark:text-white whitespace-nowrap">
                            {sem.session}
                          </td>
                          <td className="py-3.5 px-4 font-medium text-gray-700 dark:text-green-100 whitespace-nowrap">
                            {lvl.levelLabel}
                          </td>
                          <td className="py-3.5 px-4 font-semibold text-gray-800 dark:text-white whitespace-nowrap">
                            {sem.shortLabel}
                          </td>
                          <td className="py-3.5 px-4 text-center whitespace-nowrap">
                            <div className="inline-flex flex-col items-center gap-1">
                              <span
                                className={`px-2 py-0.5 rounded-md text-[11px] font-semibold ${
                                  isComplete
                                    ? 'bg-green-100 text-green-800 dark:bg-[#138601]/30 dark:text-[#4bd043]'
                                    : sem.gradedCourses > 0
                                    ? 'bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-300'
                                    : 'bg-gray-100 text-gray-600 dark:bg-white/10 dark:text-gray-300'
                                }`}
                              >
                                {sem.gradedCourses} / {sem.totalCourses} Graded
                              </span>
                              <div className="w-16 h-1.5 bg-gray-200 dark:bg-white/10 rounded-full overflow-hidden">
                                <div
                                  className="h-full bg-[#138601] dark:bg-[#4bd043] rounded-full transition-all"
                                  style={{ width: `${progressPct}%` }}
                                />
                              </div>
                            </div>
                          </td>
                          <td className="py-3.5 px-4 text-center whitespace-nowrap">
                            {sem.formattedGpa ? (
                              <span className="font-bold font-mono text-gray-900 dark:text-[#4bd043] text-sm">
                                {sem.formattedGpa}{' '}
                                <span className="text-[10px] text-gray-400 font-normal">/ 5.00</span>
                              </span>
                            ) : (
                              <span className="text-gray-400 dark:text-green-200/50 italic text-[11px]">
                                Not calculated
                              </span>
                            )}
                          </td>
                          <td className="py-3.5 px-4 text-right whitespace-nowrap">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setActiveLevel(lvl.level);
                                setActiveSemesterTab(sem.semester);
                              }}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-white bg-[#138601] hover:bg-[#0f6c01] transition-colors cursor-pointer shadow-2xs"
                            >
                              <span>{sem.gradedCourses > 0 ? 'Edit Results' : 'Enter Results'}</span>
                              <ChevronRight className="w-3.5 h-3.5" />
                            </button>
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
      </div>
    );
  }

  // =========================================================================
  // SUB-VIEW B: LEVEL VIEW (1st Semester & 2nd Semester Inline Result Entry)
  // =========================================================================
  const visibleSemesters =
    activeSemesterTab === 'All'
      ? activeLevelObj.semesters
      : activeLevelObj.semesters.filter((s) => s.semester === activeSemesterTab);

  const allVisibleRows = visibleSemesters.flatMap((s) => s.rows);
  const totalDirtyInView = allVisibleRows.filter((r) => r.isDirty).length;

  return (
    <div className="space-y-5">
      {/* Level View Top Header & Semester Switcher */}
      <div className="bg-white dark:bg-[#083002] rounded-xl p-5 border border-gray-200 dark:border-[#138601]/30 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1">
            <button
              type="button"
              onClick={() => setActiveLevel(null)}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#138601] dark:text-[#4bd043] hover:underline cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to All Levels</span>
            </button>
            <h3 className="text-base sm:text-lg font-black text-gray-900 dark:text-white flex items-center gap-2 flex-wrap">
              <span>{activeLevelObj.levelLabel} Results</span>
              <span className="text-xs font-mono font-semibold text-gray-500 dark:text-green-200/75">
                • {activeLevelObj.session} Session
              </span>
            </h3>
            <p className="text-xs text-gray-500 dark:text-green-200/80">
              Enter numerical scores (0–100) or select direct letter grades (A–F) for 1st &amp; 2nd Semester courses. Changes auto-calculate GPA in real time.
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0 flex-wrap">
            <button
              type="button"
              onClick={() => handleSaveRows(allVisibleRows, activeLevelObj.levelLabel)}
              disabled={isSavingAll || totalDirtyInView === 0}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold text-white bg-[#138601] hover:bg-[#0f6c01] transition-all cursor-pointer shadow-xs disabled:opacity-50"
            >
              {isSavingAll ? (
                <>
                  <Loader className="w-3.5 h-3.5 animate-spin" />
                  <span>Saving...</span>
                </>
              ) : (
                <>
                  <Save className="w-3.5 h-3.5" />
                  <span>
                    Save All Changes{totalDirtyInView > 0 ? ` (${totalDirtyInView})` : ''}
                  </span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Semester Filter Tabs */}
        <div className="flex items-center gap-2 pt-3 border-t border-gray-100 dark:border-[#138601]/20 flex-wrap">
          {['All', '1st Semester', '2nd Semester'].map((tab) => {
            const isSelected = activeSemesterTab === tab;
            return (
              <button
                key={tab}
                type="button"
                onClick={() => setActiveSemesterTab(tab)}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                  isSelected
                    ? 'bg-[#138601] text-white shadow-2xs'
                    : 'bg-gray-100 dark:bg-[#041801] text-gray-700 dark:text-green-100 hover:bg-gray-200 dark:hover:bg-[#138601]/20 border border-gray-200 dark:border-[#138601]/25'
                }`}
              >
                {tab === 'All'
                  ? 'Both Semesters (1st & 2nd)'
                  : tab === '1st Semester'
                  ? '1st Semester (Harmattan)'
                  : '2nd Semester (Rain)'}
              </button>
            );
          })}
        </div>
      </div>

      {/* Semester Course Offerings & Inline Result Entry Tables */}
      {visibleSemesters.map((sem) => (
        <div
          key={sem.key}
          className="bg-white dark:bg-[#083002] rounded-xl border border-gray-200 dark:border-[#138601]/30 shadow-xs overflow-hidden"
        >
          {/* Semester Header */}
          <div className="px-5 py-3.5 bg-gray-50/90 dark:bg-[#041801]/80 border-b border-gray-200 dark:border-[#138601]/20 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 flex-wrap">
              <span className="px-2.5 py-0.5 rounded bg-[#138601] text-white font-bold text-[11px]">
                {activeLevelObj.levelLabel}
              </span>
              <h4 className="text-xs sm:text-sm font-extrabold text-gray-900 dark:text-white">
                {sem.shortLabel}
              </h4>
              <span className="text-xs text-gray-500 dark:text-green-200/70">
                ({sem.gradedCourses} / {sem.totalCourses} Graded)
              </span>
            </div>

            <div className="flex items-center gap-3 text-xs flex-wrap">
              <span className="text-gray-500 dark:text-green-200/70">
                Units: <strong className="text-gray-900 dark:text-white font-mono">{sem.totalUnits}</strong>
              </span>
              <span className="text-gray-500 dark:text-green-200/70">
                QP: <strong className="text-gray-900 dark:text-white font-mono">{sem.totalQualityPoints}</strong>
              </span>
              <span className="px-2.5 py-1 rounded-md bg-emerald-100/80 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300 font-bold font-mono">
                GPA: {sem.formattedGpa || '—'}
              </span>
              {sem.dirtyCount > 0 && (
                <button
                  type="button"
                  onClick={() => handleSaveRows(sem.rows, `${activeLevelObj.levelLabel} ${sem.semester}`)}
                  disabled={isSavingAll}
                  className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-[#138601] hover:bg-[#0f6c01] text-white font-bold text-[11px] cursor-pointer disabled:opacity-50"
                >
                  <Save className="w-3 h-3" />
                  <span>Save ({sem.dirtyCount})</span>
                </button>
              )}
            </div>
          </div>

          {/* Courses Table (Matches Student Portal Results.jsx Table Columns & Controls) */}
          {sem.rows.length === 0 ? (
            <div className="p-10 text-center space-y-2">
              <BookOpen className="w-7 h-7 text-gray-400 mx-auto" />
              <p className="text-xs font-bold text-gray-800 dark:text-white">
                No catalogue courses found for {activeLevelObj.levelLabel} {sem.semester}
              </p>
              <p className="text-[11px] text-gray-500 dark:text-green-200/70">
                Use the &ldquo;+ Record Grade&rdquo; button above to add a course grade manually.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs" style={{ minWidth: '780px' }}>
                <thead className="bg-gray-50 dark:bg-[#041801]/60 text-gray-700 dark:text-green-200 font-semibold border-b border-gray-200 dark:border-[#138601]/30">
                  <tr>
                    <th className="py-3 px-4 whitespace-nowrap">Course Code</th>
                    <th className="py-3 px-4">Course Title</th>
                    <th className="py-3 px-4 text-center whitespace-nowrap">Units</th>
                    <th className="py-3 px-4 text-center whitespace-nowrap">Entry Mode</th>
                    <th className="py-3 px-4 text-center whitespace-nowrap min-w-[155px]">Score / Grade</th>
                    <th className="py-3 px-4 text-center whitespace-nowrap">Grade Point</th>
                    <th className="py-3 px-4 text-right whitespace-nowrap">Quality Points</th>
                    <th className="py-3 px-4 text-center whitespace-nowrap">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 dark:divide-[#138601]/15">
                  {sem.rows.map((row, idx) => {
                    const isScoreMode = row.entryMode !== 'grade';
                    return (
                      <tr
                        key={row.rowKey}
                        className={
                          idx % 2 === 0
                            ? 'bg-white dark:bg-[#083002] hover:bg-gray-50/70 dark:hover:bg-[#041801]/40 transition-colors'
                            : 'bg-gray-50/40 dark:bg-[#041801]/20 hover:bg-gray-50/70 dark:hover:bg-[#041801]/40 transition-colors'
                        }
                      >
                        {/* 1. Course Code */}
                        <td className="py-3 px-4 font-mono font-bold text-gray-900 dark:text-white whitespace-nowrap">
                          {row.code}
                        </td>

                        {/* 2. Course Title */}
                        <td className="py-3 px-4 text-gray-700 dark:text-green-100 min-w-[180px]">
                          {row.title}
                        </td>

                        {/* 3. Units */}
                        <td className="py-3 px-4 text-center font-semibold text-gray-800 dark:text-white whitespace-nowrap">
                          {row.units}
                        </td>

                        {/* 4. Entry Mode Toggle (Score | Grade) */}
                        <td className="py-3 px-4 text-center whitespace-nowrap">
                          <div className="inline-flex rounded-lg bg-gray-100 dark:bg-[#041801] p-0.5 border border-gray-200 dark:border-[#138601]/30">
                            <button
                              type="button"
                              onClick={() => {
                                if (!isScoreMode) handleModeSwitch(row, 'score');
                              }}
                              className={`px-2.5 py-1 text-[11px] font-semibold rounded-md transition-all cursor-pointer ${
                                isScoreMode
                                  ? 'bg-white dark:bg-[#138601] text-[#138601] dark:text-white shadow-2xs'
                                  : 'text-gray-500 dark:text-green-200/60 hover:text-gray-900'
                              }`}
                            >
                              Score
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                if (isScoreMode) handleModeSwitch(row, 'grade');
                              }}
                              className={`px-2.5 py-1 text-[11px] font-semibold rounded-md transition-all cursor-pointer ${
                                !isScoreMode
                                  ? 'bg-white dark:bg-[#138601] text-[#138601] dark:text-white shadow-2xs'
                                  : 'text-gray-500 dark:text-green-200/60 hover:text-gray-900'
                              }`}
                            >
                              Grade
                            </button>
                          </div>
                        </td>

                        {/* 5. Score or Direct Grade Input */}
                        <td className="py-3 px-4 text-center whitespace-nowrap">
                          {isScoreMode ? (
                            <div className="inline-flex flex-col items-center">
                              <div className="flex items-center gap-2">
                                <input
                                  type="number"
                                  min="0"
                                  max="100"
                                  step="1"
                                  placeholder="0 - 100"
                                  value={row.score !== undefined && row.score !== null ? row.score : ''}
                                  onChange={(e) => handleScoreChange(row, e.target.value)}
                                  className={`w-20 px-2.5 py-1.5 text-xs text-center font-semibold rounded-lg border text-gray-900 dark:text-white bg-white dark:bg-[#041801] focus:outline-none focus:ring-1 focus:ring-[#138601] ${
                                    row.scoreError
                                      ? 'border-red-500'
                                      : 'border-gray-300 dark:border-[#138601]/40'
                                  }`}
                                />
                                {row.grade && (
                                  <span
                                    className={`w-6 h-6 flex items-center justify-center rounded-md font-bold text-xs ${
                                      row.grade === 'A'
                                        ? 'bg-green-100 text-green-800 dark:bg-[#138601]/40 dark:text-[#4bd043]'
                                        : row.grade === 'F'
                                        ? 'bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300'
                                        : 'bg-gray-100 text-gray-800 dark:bg-white/10 dark:text-gray-200'
                                    }`}
                                  >
                                    {row.grade}
                                  </span>
                                )}
                              </div>
                              {row.scoreError && (
                                <span className="text-[10px] text-red-500 mt-1">{row.scoreError}</span>
                              )}
                            </div>
                          ) : (
                            <select
                              value={row.grade || ''}
                              onChange={(e) => handleGradeChange(row, e.target.value)}
                              className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-gray-300 dark:border-[#138601]/40 bg-white dark:bg-[#041801] text-gray-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-[#138601] cursor-pointer"
                            >
                              <option value="">Select Grade</option>
                              {SUPPORTED_LETTER_GRADES.map((g) => (
                                <option key={g} value={g}>
                                  {g} ({letterGradeToPoint(g).toFixed(1)} GP)
                                </option>
                              ))}
                            </select>
                          )}
                        </td>

                        {/* 6. Grade Point */}
                        <td className="py-3 px-4 text-center whitespace-nowrap font-mono">
                          {row.gradePoint !== null && row.gradePoint !== undefined ? (
                            <span className="font-bold text-gray-900 dark:text-white">
                              {Number(row.gradePoint).toFixed(1)}
                            </span>
                          ) : (
                            <span className="text-gray-400">—</span>
                          )}
                        </td>

                        {/* 7. Quality Points */}
                        <td className="py-3 px-4 text-right whitespace-nowrap font-mono">
                          {row.qualityPoints !== null && row.qualityPoints !== undefined ? (
                            <span className="font-bold text-gray-900 dark:text-white">
                              {Number(row.qualityPoints).toFixed(1)}
                            </span>
                          ) : (
                            <span className="text-gray-400">—</span>
                          )}
                        </td>

                        {/* 8. Status & Optional Delete */}
                        <td className="py-3 px-4 text-center whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            {row.isDirty ? (
                              <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                                Unsaved
                              </span>
                            ) : row.isGraded ? (
                              <span
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold ${
                                  row.grade === 'F'
                                    ? 'bg-red-100 text-red-700 dark:bg-red-950/60 dark:text-red-300'
                                    : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                                }`}
                              >
                                <CheckCircle2 className="w-3 h-3" />
                                <span>{row.grade === 'F' ? 'Carry Over' : 'Saved'}</span>
                              </span>
                            ) : (
                              <span className="text-[11px] text-gray-400 italic">Not graded</span>
                            )}

                            {row.savedRecord && onDeleteResult && (
                              <button
                                type="button"
                                onClick={() => onDeleteResult(row.savedRecord)}
                                className="p-1 rounded text-red-500 hover:bg-red-50 dark:hover:bg-[#041801] cursor-pointer"
                                title="Delete saved grade"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
