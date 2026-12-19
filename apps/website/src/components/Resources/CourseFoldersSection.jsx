import React, { useState, useEffect } from 'react';
import { FiExternalLink, FiChevronRight, FiArrowLeft, FiFolder, FiLock } from 'react-icons/fi';
import {
  fetchCourseFolders,
  getLocalCourseFolders,
  DEFAULT_COURSE_FOLDERS
} from '@nacos/supabase';

const SEMESTER_LIST = ['First Semester', 'Second Semester'];

/**
 * Pixel-perfect SVG Course Folder graphic matching the design specification.
 * Features an authentic amber/golden folder with an open front flap and document sheets peeking out.
 */
const CourseFolderGraphic = () => (
  <svg
    viewBox="0 0 176 124"
    className="w-full max-w-[190px] mx-auto h-auto transition-transform duration-300 group-hover:scale-105 select-none"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    aria-hidden="true"
  >
    {/* Darker amber back folder flap with top-left tab */}
    <path
      d="M 12 28 C 12 18 18 14 26 14 L 60 14 C 66 14 70 17 73 22 L 78 30 L 154 30 C 162 30 166 34 166 42 L 166 98 C 166 106 160 110 152 110 L 26 110 C 18 110 12 106 12 98 Z"
      fill="#d97706"
    />

    {/* White inner paper document peeking out from folder opening */}
    <rect
      x="22"
      y="22"
      width="134"
      height="52"
      rx="6"
      fill="#ffffff"
      stroke="#e5e7eb"
      strokeWidth="1.2"
    />
    <rect x="28" y="27" width="122" height="3" rx="1.5" fill="#f1f5f9" />
    <rect x="28" y="34" width="86" height="3" rx="1.5" fill="#f1f5f9" />

    {/* Front golden amber folder body with smooth rounded bottom corners */}
    <path
      d="M 12 38 L 166 38 L 166 98 C 166 108 156 114 146 114 L 32 114 C 22 114 12 108 12 98 Z"
      fill="#f59e0b"
    />

    {/* Subtle top edge highlight on front flap */}
    <line
      x1="12"
      y1="38"
      x2="166"
      y2="38"
      stroke="#fbbf24"
      strokeWidth="1.5"
    />
  </svg>
);

const getLevelCourseCount = (folder) => {
  if (!folder?.semesters || typeof folder.semesters !== 'object') return 0;
  return SEMESTER_LIST.reduce((sum, sem) => {
    const arr = folder.semesters[sem];
    return sum + (Array.isArray(arr) ? arr.length : 0);
  }, 0);
};

export const CourseFoldersSection = ({
  onToast,
  isLoggedIn = false,
  onRequireAuth,
  onDrillStateChange,
  resetSignal = 0
}) => {
  const [folders, setFolders] = useState(() => getLocalCourseFolders() || DEFAULT_COURSE_FOLDERS);
  const [selectedLevel, setSelectedLevel] = useState(null);
  const [selectedSemester, setSelectedSemester] = useState(null);

  useEffect(() => {
    if (resetSignal > 0) {
      setSelectedLevel(null);
      setSelectedSemester(null);
    }
  }, [resetSignal]);

  useEffect(() => {
    onDrillStateChange?.(Boolean(selectedLevel));
  }, [selectedLevel, onDrillStateChange]);

  useEffect(() => {
    let isMounted = true;

    fetchCourseFolders()
      .then((data) => {
        if (isMounted && Array.isArray(data) && data.length > 0) {
          setFolders(data);
        }
      })
      .catch((err) => {
        console.warn('[CourseFoldersSection] Error loading folders:', err);
      });

    const handleUpdate = (e) => {
      if (isMounted && e.detail && Array.isArray(e.detail)) {
        setFolders(e.detail);
      }
    };

    window.addEventListener('nacos_course_folders_updated', handleUpdate);
    return () => {
      isMounted = false;
      window.removeEventListener('nacos_course_folders_updated', handleUpdate);
    };
  }, []);

  const notify = (msg) => {
    if (onToast) {
      onToast(msg, 'info');
    } else {
      alert(msg);
    }
  };

  const guardAuth = (label) => {
    if (!isLoggedIn) {
      onRequireAuth?.(label);
      return false;
    }
    return true;
  };

  const activeLevelObj = selectedLevel
    ? folders.find((f) => f.level === selectedLevel) || null
    : null;

  const activeCourseFolders =
    activeLevelObj && selectedSemester
      ? Array.isArray(activeLevelObj.semesters?.[selectedSemester])
        ? activeLevelObj.semesters[selectedSemester]
        : []
      : [];

  const handleBack = () => {
    if (selectedSemester) {
      setSelectedSemester(null);
    } else if (selectedLevel) {
      setSelectedLevel(null);
    }
  };

  const handleLevelClick = (folder) => {
    if (!guardAuth(folder.level)) return;
    setSelectedLevel(folder.level);
    setSelectedSemester(null);
  };

  const handleSemesterClick = (semesterName) => {
    if (!guardAuth(`${selectedLevel} — ${semesterName}`)) return;
    setSelectedSemester(semesterName);
  };

  const handleCourseClick = (e, course) => {
    if (!guardAuth(`${selectedLevel} — ${course.name}`)) {
      e.preventDefault();
      return;
    }
    const url = String(course?.drive_url || '').trim();
    if (!url || url === '#') {
      e.preventDefault();
      notify(`The Google Drive link for ${course.name} is being configured by the academic committee.`);
    }
  };

  return (
    <div className="mb-8 sm:mb-10">
      {/* Breadcrumb Navigation Bar when drilled into a Level or Semester */}
      {selectedLevel && (
        <div className="flex flex-wrap items-center justify-between gap-3 mb-6 p-3 rounded-xl bg-gray-50 dark:bg-[#083002]/60 border border-gray-200/80 dark:border-[#138601]/30">
          <div className="flex flex-wrap items-center gap-1.5 text-xs sm:text-sm font-semibold">
            <button
              type="button"
              onClick={handleBack}
              className="inline-flex items-center gap-1 px-2.5 py-1 mr-1 rounded-lg bg-white dark:bg-[#041801] border border-gray-200 dark:border-[#138601]/30 text-gray-700 dark:text-green-200 hover:border-[#138601] hover:text-[#138601] dark:hover:text-[#4bd043] transition-colors cursor-pointer"
            >
              <FiArrowLeft className="w-3.5 h-3.5" />
              <span>Back</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setSelectedLevel(null);
                setSelectedSemester(null);
              }}
              className="text-gray-500 dark:text-green-200/70 hover:text-[#138601] dark:hover:text-[#4bd043] transition-colors cursor-pointer"
            >
              Catalog &amp; Archive
            </button>

            <FiChevronRight className="w-3.5 h-3.5 text-gray-400" />

            <button
              type="button"
              onClick={() => setSelectedSemester(null)}
              className={`transition-colors cursor-pointer ${
                !selectedSemester
                  ? 'text-[#138601] dark:text-[#4bd043] font-bold'
                  : 'text-gray-500 dark:text-green-200/70 hover:text-[#138601] dark:hover:text-[#4bd043]'
              }`}
            >
              {selectedLevel}
            </button>

            {selectedSemester && (
              <>
                <FiChevronRight className="w-3.5 h-3.5 text-gray-400" />
                <span className="text-[#138601] dark:text-[#4bd043] font-bold">
                  {selectedSemester}
                </span>
              </>
            )}
          </div>

          {/* Optional legacy root Drive link for the selected level */}
          {isLoggedIn && activeLevelObj?.drive_url && activeLevelObj.drive_url.trim() && (
            <a
              href={activeLevelObj.drive_url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#138601] dark:text-[#4bd043] hover:underline"
            >
              <span>Open {activeLevelObj.shortLevel || activeLevelObj.level} Root Drive</span>
              <FiExternalLink className="w-3 h-3" />
            </a>
          )}
        </div>
      )}

      {/* VIEW 1: ACADEMIC LEVELS (100 Level - 500 Level) */}
      {!selectedLevel && (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-4 sm:gap-6 items-stretch">
          {folders.map((folder) => {
            const totalCourses = getLevelCourseCount(folder);
            const hasRootUrl = Boolean(folder.drive_url && folder.drive_url.trim() && folder.drive_url !== '#');
            const isActive = totalCourses > 0 || hasRootUrl;

            return (
              <button
                key={folder.level}
                type="button"
                onClick={() => handleLevelClick(folder)}
                className="group relative flex flex-col items-center p-3 sm:p-4 rounded-xl bg-white dark:bg-[#083002]/40 hover:bg-gray-50/80 dark:hover:bg-[#083002] border border-gray-100 dark:border-[#138601]/20 hover:border-[#138601]/30 dark:hover:border-[#138601]/50 transition-all duration-300 hover:shadow-md hover:-translate-y-1 text-center cursor-pointer"
                title={isLoggedIn ? `Browse ${folder.level} folders` : `Sign in to access ${folder.level} folders`}
              >
                <div className="w-full flex items-center justify-center py-1">
                  <CourseFolderGraphic />
                </div>

                <div className="mt-2 space-y-1 w-full">
                  <h3 className="font-extrabold text-gray-900 dark:text-white text-sm sm:text-base tracking-tight group-hover:text-[#138601] dark:group-hover:text-[#4bd043] transition-colors">
                    {folder.level}
                  </h3>

                  <div className="inline-flex items-center gap-1 text-[11px] font-semibold text-gray-500 dark:text-green-200/70 group-hover:text-[#138601] dark:group-hover:text-[#4bd043] transition-colors">
                    {!isLoggedIn ? (
                      <>
                        <FiLock className="w-3 h-3" />
                        <span>Sign in to open</span>
                      </>
                    ) : (
                      <>
                        <span>
                          {totalCourses > 0
                            ? `${totalCourses} course${totalCourses === 1 ? '' : 's'}`
                            : '2 Semesters'}
                        </span>
                        <FiChevronRight className="w-3 h-3 transition-transform group-hover:translate-x-0.5" />
                      </>
                    )}
                  </div>
                </div>

                <div className="absolute top-2.5 right-2.5">
                  {!isLoggedIn ? (
                    <FiLock className="w-3.5 h-3.5 text-gray-400 dark:text-green-200/60" title="Login required" />
                  ) : (
                    <span
                      className={`inline-block w-2 h-2 rounded-full ${
                        isActive ? 'bg-emerald-500' : 'bg-amber-400'
                      }`}
                      title={isActive ? 'Resources available' : 'Folders being configured'}
                    />
                  )}
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* VIEW 2: SEMESTERS (First Semester & Second Semester) */}
      {selectedLevel && !selectedSemester && activeLevelObj && (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 sm:gap-6 items-stretch py-2">
          {SEMESTER_LIST.map((semesterName) => {
            const semCourses = Array.isArray(activeLevelObj.semesters?.[semesterName])
              ? activeLevelObj.semesters[semesterName]
              : [];

            return (
              <button
                key={semesterName}
                type="button"
                onClick={() => handleSemesterClick(semesterName)}
                className="group relative flex flex-col items-center p-4 sm:p-5 rounded-xl bg-white dark:bg-[#083002]/40 hover:bg-gray-50/80 dark:hover:bg-[#083002] border border-gray-100 dark:border-[#138601]/20 hover:border-[#138601]/30 dark:hover:border-[#138601]/50 transition-all duration-300 hover:shadow-md hover:-translate-y-1 text-center cursor-pointer"
                title={`Open ${activeLevelObj.level} — ${semesterName}`}
              >
                <div className="w-full flex items-center justify-center py-1">
                  <CourseFolderGraphic />
                </div>

                <div className="mt-2.5 space-y-1 w-full">
                  <h3 className="font-extrabold text-gray-900 dark:text-white text-sm sm:text-base tracking-tight group-hover:text-[#138601] dark:group-hover:text-[#4bd043] transition-colors">
                    {semesterName}
                  </h3>

                  <div className="inline-flex items-center gap-1 text-[11px] font-semibold text-gray-500 dark:text-green-200/70 group-hover:text-[#138601] dark:group-hover:text-[#4bd043] transition-colors">
                    <span>
                      {semCourses.length > 0
                        ? `${semCourses.length} folder${semCourses.length === 1 ? '' : 's'}`
                        : 'No folders yet'}
                    </span>
                    <FiChevronRight className="w-3 h-3 transition-transform group-hover:translate-x-0.5" />
                  </div>
                </div>

                <div className="absolute top-2.5 right-2.5">
                  <span
                    className={`inline-block w-2 h-2 rounded-full ${
                      semCourses.length > 0 ? 'bg-emerald-500' : 'bg-amber-400'
                    }`}
                  />
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* VIEW 3: COURSE FOLDERS INSIDE SELECTED SEMESTER (e.g. BIO 101, CHM 101) */}
      {selectedLevel && selectedSemester && (
        activeCourseFolders.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 px-6 text-center rounded-xl bg-gray-50/70 dark:bg-[#083002]/30 border border-dashed border-gray-300 dark:border-[#138601]/30">
            <FiFolder className="w-10 h-10 text-amber-500/80 mb-3" />
            <h3 className="text-sm sm:text-base font-bold text-gray-900 dark:text-white">
              No course folders yet for {selectedLevel} &mdash; {selectedSemester}
            </h3>
            <p className="text-xs text-gray-500 dark:text-green-200/70 mt-1 max-w-md">
              Course Drive folders created by the academic committee will appear here automatically.
            </p>
            {activeLevelObj?.drive_url && activeLevelObj.drive_url.trim() && (
              <a
                href={activeLevelObj.drive_url}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-[#138601] hover:bg-[#0f6c01] text-white transition-colors"
              >
                <span>Open {selectedLevel} Google Drive</span>
                <FiExternalLink className="w-3.5 h-3.5" />
              </a>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-4 sm:gap-6 items-stretch py-2">
            {activeCourseFolders.map((course) => {
              const hasUrl = Boolean(course.drive_url && course.drive_url.trim() && course.drive_url !== '#');
              return (
                <a
                  key={course.id || course.name}
                  href={isLoggedIn && hasUrl ? course.drive_url : '#'}
                  target={isLoggedIn && hasUrl ? '_blank' : '_self'}
                  rel={isLoggedIn && hasUrl ? 'noopener noreferrer' : undefined}
                  onClick={(e) => handleCourseClick(e, course)}
                  className="group relative flex flex-col items-center p-3 sm:p-4 rounded-xl bg-white dark:bg-[#083002]/40 hover:bg-gray-50/80 dark:hover:bg-[#083002] border border-gray-100 dark:border-[#138601]/20 hover:border-[#138601]/30 dark:hover:border-[#138601]/50 transition-all duration-300 hover:shadow-md hover:-translate-y-1 text-center cursor-pointer"
                  title={hasUrl ? `Open ${course.name} Google Drive Folder` : `${course.name} (link pending)`}
                >
                  <div className="w-full flex items-center justify-center py-1">
                    <CourseFolderGraphic />
                  </div>

                  <div className="mt-2 space-y-1 w-full">
                    <h3 className="font-extrabold text-gray-900 dark:text-white text-sm sm:text-base tracking-tight group-hover:text-[#138601] dark:group-hover:text-[#4bd043] transition-colors truncate px-1">
                      {course.name}
                    </h3>

                    <div className="inline-flex items-center gap-1 text-[11px] font-semibold text-gray-500 dark:text-green-200/70 group-hover:text-[#138601] dark:group-hover:text-[#4bd043] transition-colors">
                      <span>Google Drive</span>
                      <FiExternalLink className="w-3 h-3 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                    </div>
                  </div>

                  <div className="absolute top-2.5 right-2.5">
                    <span
                      className={`inline-block w-2 h-2 rounded-full ${
                        hasUrl ? 'bg-emerald-500' : 'bg-amber-400'
                      }`}
                      title={hasUrl ? 'Live Google Drive Linked' : 'Drive Link Pending'}
                    />
                  </div>
                </a>
              );
            })}
          </div>
        )
      )}
    </div>
  );
};

export default CourseFoldersSection;
