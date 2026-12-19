import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { FiExternalLink, FiChevronRight, FiFolder, FiLock } from 'react-icons/fi';
import {
  fetchCourseFolders,
  getLocalCourseFolders,
  DEFAULT_COURSE_FOLDERS
} from '@nacos/supabase';

const SEMESTER_LIST = ['First Semester', 'Second Semester'];

export const levelToSlug = (level) =>
  String(level || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '-');

export const semesterToSlug = (sem) =>
  String(sem || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '-');

/**
 * Apple macOS-style blue folder graphic with layered sky-to-cobalt gradients,
 * subtle inner document sheet, and crisp top bevel highlight.
 */
const CourseFolderGraphic = ({ compact = false }) => {
  const uid = React.useId();
  return (
    <svg
      viewBox="0 0 176 132"
      className={`w-full ${compact ? 'max-w-[165px]' : 'max-w-[190px]'} mx-auto h-auto transition-transform duration-300 group-hover:scale-105 select-none drop-shadow-[0_6px_14px_rgba(37,99,235,0.22)]`}
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={`${uid}-back`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#60B6FB" />
          <stop offset="100%" stopColor="#2B84E8" />
        </linearGradient>
        <linearGradient id={`${uid}-front`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#7DCBFF" />
          <stop offset="35%" stopColor="#52AFFA" />
          <stop offset="100%" stopColor="#2F8DF0" />
        </linearGradient>
        <linearGradient id={`${uid}-sheen`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.45" />
          <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
        </linearGradient>
      </defs>

      {/* Back flap with Apple-style rounded top-left tab */}
      <path
        d="M 10 28 C 10 17 17 12 28 12 L 62 12 C 69 12 73 15 78 21 L 84 28 C 86 30 89 31 92 31 L 148 31 C 159 31 166 37 166 47 L 166 106 C 166 116 159 122 148 122 L 28 122 C 17 122 10 116 10 106 Z"
        fill={`url(#${uid}-back)`}
      />

      {/* Crisp white document edge peeking slightly out */}
      <rect
        x="20"
        y="34"
        width="136"
        height="34"
        rx="6"
        fill="#F8FBFF"
        stroke="#D8EAFF"
        strokeWidth="1"
      />

      {/* Front glossy macOS folder body */}
      <path
        d="M 10 47 C 10 41 15 37 21 37 L 155 37 C 161 37 166 41 166 47 L 166 106 C 166 117 158 124 146 124 L 30 124 C 18 124 10 117 10 106 Z"
        fill={`url(#${uid}-front)`}
      />

      {/* Top soft glass sheen */}
      <path
        d="M 11 47 C 11 41.5 15.5 38 21 38 L 155 38 C 160.5 38 165 41.5 165 47 L 165 60 L 11 60 Z"
        fill={`url(#${uid}-sheen)`}
      />

      {/* Subtle bottom rim shadow */}
      <path
        d="M 12 109 C 12 117 19 122 30 122 L 146 122 C 157 122 164 117 164 109"
        stroke="#1C6DD0"
        strokeOpacity="0.45"
        strokeWidth="2"
        strokeLinecap="round"
      />

      {/* Subtle top edge highlight line */}
      <line
        x1="20"
        y1="38.2"
        x2="156"
        y2="38.2"
        stroke="#FFFFFF"
        strokeOpacity="0.6"
        strokeWidth="1.2"
        strokeLinecap="round"
      />
    </svg>
  );
};

const getLevelCourseCount = (folder) => {
  if (!folder?.semesters || typeof folder.semesters !== 'object') return 0;
  return SEMESTER_LIST.reduce((sum, sem) => {
    const arr = folder.semesters[sem];
    return sum + (Array.isArray(arr) ? arr.length : 0);
  }, 0);
};

export const CourseFoldersSection = ({
  levelSlug = '',
  semesterSlug = '',
  onToast,
  isLoggedIn = false,
  onRequireAuth,
  onDrillStateChange
}) => {
  const navigate = useNavigate();
  const [folders, setFolders] = useState(() => getLocalCourseFolders() || DEFAULT_COURSE_FOLDERS);

  const normalizedLevelSlug = String(levelSlug || '').trim().toLowerCase();
  const activeLevelObj = normalizedLevelSlug
    ? folders.find((f) => levelToSlug(f.level) === normalizedLevelSlug || levelToSlug(f.shortLevel) === normalizedLevelSlug) || null
    : null;

  const normalizedSemSlug = String(semesterSlug || '').trim().toLowerCase();
  const activeSemesterName = normalizedSemSlug
    ? SEMESTER_LIST.find((sem) => semesterToSlug(sem) === normalizedSemSlug) || null
    : null;

  const isInsideLevel = Boolean(normalizedLevelSlug && activeLevelObj);
  const isInsideSemester = Boolean(isInsideLevel && activeSemesterName);

  useEffect(() => {
    onDrillStateChange?.(isInsideLevel);
  }, [isInsideLevel, onDrillStateChange]);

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

  const handleLevelClick = (folder) => {
    if (!guardAuth(folder.level)) return;
    window.scrollTo(0, 0);
    navigate(`/resources/${levelToSlug(folder.level)}`);
  };

  const handleSemesterClick = (semesterName) => {
    if (!guardAuth(`${activeLevelObj?.level || ''} — ${semesterName}`)) return;
    window.scrollTo(0, 0);
    navigate(`/resources/${levelToSlug(activeLevelObj.level)}/${semesterToSlug(semesterName)}`);
  };

  const handleCourseClick = (e, course) => {
    if (!guardAuth(`${activeLevelObj?.level || ''} — ${course.name}`)) {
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
      {/* VIEW 1: /resources — ACADEMIC LEVEL FOLDERS (100 Level - 500 Level) */}
      {!isInsideLevel && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6 items-stretch">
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

      {/* VIEW 2 & 3: /resources/:levelSlug and /resources/:levelSlug/:semesterSlug */}
      {isInsideLevel && (
        !isLoggedIn ? (
          <div className="flex flex-col items-center justify-center py-16 px-6 text-center rounded-2xl bg-white dark:bg-[#083002]/60 border border-gray-200 dark:border-[#138601]/30 shadow-xs space-y-3">
            <div className="w-12 h-12 rounded-xl bg-[#138601]/15 text-[#138601] dark:text-[#4bd043] flex items-center justify-center">
              <FiLock className="w-6 h-6" />
            </div>
            <h3 className="text-base sm:text-lg font-bold text-gray-900 dark:text-white">
              Sign in required to access {activeLevelObj.level} folders
            </h3>
            <p className="text-xs sm:text-sm text-gray-500 dark:text-green-200/75 max-w-md">
              Please sign in to your NACOS FUTO student account to browse course folders and open Google Drive materials.
            </p>
            <button
              type="button"
              onClick={() => onRequireAuth?.(activeLevelObj.level)}
              className="mt-2 px-5 py-2.5 rounded-lg bg-[#138601] hover:bg-[#0f6c01] text-white text-xs sm:text-sm font-semibold transition-colors cursor-pointer"
            >
              Sign In to Portal
            </button>
          </div>
        ) : !isInsideSemester ? (
          /* VIEW 2: /resources/:levelSlug — FIRST SEMESTER & SECOND SEMESTER FOLDERS */
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6 items-stretch">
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
        ) : (
          /* VIEW 3: /resources/:levelSlug/:semesterSlug — COURSE FOLDERS */
          (() => {
            const semCourses = Array.isArray(activeLevelObj.semesters?.[activeSemesterName])
              ? activeLevelObj.semesters[activeSemesterName]
              : [];

            if (semCourses.length === 0) {
              return (
                <div className="flex flex-col items-center justify-center py-16 px-6 text-center rounded-2xl bg-gray-50/70 dark:bg-[#083002]/30 border border-dashed border-gray-300 dark:border-[#138601]/30">
                  <FiFolder className="w-10 h-10 text-blue-500/80 mb-3" />
                  <h3 className="text-sm sm:text-base font-bold text-gray-900 dark:text-white">
                    No course folders yet for {activeLevelObj.level} &mdash; {activeSemesterName}
                  </h3>
                  <p className="text-xs text-gray-500 dark:text-green-200/70 mt-1 max-w-md">
                    Course Drive folders created by the academic committee will appear here automatically.
                  </p>
                  {activeLevelObj.drive_url && activeLevelObj.drive_url.trim() && (
                    <a
                      href={activeLevelObj.drive_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-[#138601] hover:bg-[#0f6c01] text-white transition-colors"
                    >
                      <span>Open {activeLevelObj.level} Google Drive</span>
                      <FiExternalLink className="w-3.5 h-3.5" />
                    </a>
                  )}
                </div>
              );
            }

            return (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6 items-stretch">
                {semCourses.map((course) => {
                  const hasUrl = Boolean(course.drive_url && course.drive_url.trim() && course.drive_url !== '#');
                  return (
                    <a
                      key={course.id || course.name}
                      href={hasUrl ? course.drive_url : '#'}
                      target={hasUrl ? '_blank' : '_self'}
                      rel={hasUrl ? 'noopener noreferrer' : undefined}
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
            );
          })()
        )
      )}
    </div>
  );
};

export default CourseFoldersSection;
