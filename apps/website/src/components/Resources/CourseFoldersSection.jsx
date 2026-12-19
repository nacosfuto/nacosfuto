import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { FiExternalLink, FiFolder, FiLock } from 'react-icons/fi';
import {
  fetchCourseFolders,
  getLocalCourseFolders,
  DEFAULT_COURSE_FOLDERS
} from '@nacos/supabase';

const SEMESTER_LIST = ['First Semester', 'Second Semester'];

// eslint-disable-next-line react-refresh/only-export-components
export const levelToSlug = (level) =>
  String(level || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '-');

// eslint-disable-next-line react-refresh/only-export-components
export const semesterToSlug = (sem) =>
  String(sem || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '-');

/**
 * Modern File Manager folder icon in blue (matching the sloped tab,
 * white peeking sheet, and bottom-left item count style).
 */
export const BlueFolderIcon = ({ count = null }) => {
  const uid = React.useId();
  return (
    <svg
      viewBox="0 0 120 96"
      className="w-20 h-16 sm:w-24 sm:h-20 mx-auto transition-transform duration-200 group-hover:scale-105 select-none drop-shadow-[0_4px_10px_rgba(29,78,216,0.22)]"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={`${uid}-back`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#1D72FE" />
          <stop offset="100%" stopColor="#1557C0" />
        </linearGradient>
        <linearGradient id={`${uid}-front`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#60B2FF" />
          <stop offset="40%" stopColor="#3B93FA" />
          <stop offset="100%" stopColor="#1E6CE5" />
        </linearGradient>
      </defs>

      {/* Back flap with sloped top-left tab */}
      <path
        d="M 8 20 C 8 13.5 13 9 19.5 9 L 40 9 C 44.5 9 47.5 10.8 50.5 14.5 L 56.5 22 L 103.5 22 C 109.5 22 114 26.5 114 32.5 L 114 78 C 114 84 109.5 88.5 103.5 88.5 L 18.5 88.5 C 12.5 88.5 8 84 8 78 Z"
        fill={`url(#${uid}-back)`}
      />

      {/* Crisp white document sheet peeking out */}
      <rect
        x="14"
        y="17.5"
        width="44"
        height="16"
        rx="2.5"
        fill="#FFFFFF"
      />

      {/* Front blue body with sloped cutout matching the reference */}
      <path
        d="M 8 30 C 8 26.5 10.8 24 14.5 24 L 46 24 C 49.5 24 52 22.8 54.5 20 L 58.2 16 C 59.8 14.3 61.8 13.5 64 13.5 L 105.5 13.5 C 110.5 13.5 114 17.5 114 22.5 L 114 78 C 114 84.5 109.2 89 102.8 89 L 19.2 89 C 12.8 89 8 84.5 8 78 Z"
        fill={`url(#${uid}-front)`}
      />

      {/* Soft top edge highlight */}
      <path
        d="M 10 28 C 11 25.5 12.5 24.7 15 24.7 L 46.2 24.7 C 49.8 24.7 52.5 23.4 55 20.6 L 58.5 16.7 C 60 15.1 61.8 14.3 64 14.3 L 105.5 14.3 C 109.2 14.3 111.8 16.4 112.8 19.2"
        stroke="#FFFFFF"
        strokeOpacity="0.45"
        strokeWidth="1.2"
        strokeLinecap="round"
      />

      {/* Item count stamped bottom-left inside the folder */}
      {count !== null && count !== undefined && (
        <text
          x="18"
          y="78"
          fill="#0B2E6B"
          fillOpacity="0.72"
          fontSize="16"
          fontWeight="700"
          fontFamily="ui-sans-serif, system-ui, -apple-system, sans-serif"
        >
          {count}
        </text>
      )}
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
  selectedLevel = 'All Levels',
  selectedSemester = 'All Semesters',
  searchQuery = '',
  onToast,
  isLoggedIn = false,
  onRequireAuth,
  onDrillStateChange,
  onFolderMatchCountChange,
  children = null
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
    if (!onFolderMatchCountChange || isInsideLevel) return;
    const hasLevelFilter = selectedLevel && selectedLevel !== 'All Levels';
    const hasSemesterFilter = selectedSemester && selectedSemester !== 'All Semesters';
    const normalizedSearch = String(searchQuery || '').trim().toLowerCase();
    if (!normalizedSearch) {
      onFolderMatchCountChange(folders.length);
      return;
    }
    const levelsToSearch = hasLevelFilter
      ? folders.filter((f) => f.level.toLowerCase() === selectedLevel.toLowerCase())
      : folders;
    const semestersToSearch = hasSemesterFilter ? [selectedSemester] : SEMESTER_LIST;
    let count = 0;
    if (!hasSemesterFilter) {
      count += levelsToSearch.filter((lvl) => `${lvl.level} ${lvl.shortLevel || ''}`.toLowerCase().includes(normalizedSearch)).length;
    }
    for (const lvl of levelsToSearch) {
      for (const semName of semestersToSearch) {
        const list = Array.isArray(lvl.semesters?.[semName]) ? lvl.semesters[semName] : [];
        count += list.filter((course) =>
          `${course?.name || ''} ${course?.course_code || ''} ${lvl.level} ${lvl.shortLevel || ''} ${semName}`.toLowerCase().includes(normalizedSearch)
        ).length;
      }
    }
    onFolderMatchCountChange(count);
  }, [folders, selectedLevel, selectedSemester, searchQuery, isInsideLevel, onFolderMatchCountChange]);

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
    onToast?.(msg, 'info');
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

  const tileBaseClass =
    'group relative flex flex-col items-center justify-start p-3 sm:p-4 rounded-2xl bg-gray-100/70 dark:bg-white/[0.06] hover:bg-gray-200/70 dark:hover:bg-white/[0.11] border border-gray-200/70 dark:border-white/[0.08] transition-all duration-200 text-center cursor-pointer';

  const gridClass = 'grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3 sm:gap-4 items-stretch';

  return (
    <div className="mb-8 sm:mb-10">
      {/* VIEW 1: /resources — RESPECTS TOP LEVEL, SEMESTER & SEARCH FILTERS */}
      {!isInsideLevel && (() => {
        const hasLevelFilter = selectedLevel && selectedLevel !== 'All Levels';
        const hasSemesterFilter = selectedSemester && selectedSemester !== 'All Semesters';
        const normalizedSearch = String(searchQuery || '').trim().toLowerCase();

        // Case S: Active search query -> show only matching course/level folders
        if (normalizedSearch) {
          const levelsToSearch = hasLevelFilter
            ? folders.filter((f) => f.level.toLowerCase() === selectedLevel.toLowerCase())
            : folders;

          const semestersToSearch = hasSemesterFilter ? [selectedSemester] : SEMESTER_LIST;

          const matchedCourses = levelsToSearch.flatMap((lvl) =>
            semestersToSearch.flatMap((semName) => {
              const list = Array.isArray(lvl.semesters?.[semName]) ? lvl.semesters[semName] : [];
              return list
                .filter((course) => {
                  const hay = `${course?.name || ''} ${course?.course_code || ''} ${lvl.level} ${lvl.shortLevel || ''} ${semName}`.toLowerCase();
                  return hay.includes(normalizedSearch);
                })
                .map((course) => ({
                  ...course,
                  __levelLabel: lvl.shortLevel || lvl.level,
                  __fullLevel: lvl.level,
                  __semesterName: semName,
                  __shortSem: semName === 'First Semester' ? '1st Sem' : semName === 'Second Semester' ? '2nd Sem' : semName
                }));
            })
          );

          const matchedTopLevels = !hasSemesterFilter
            ? levelsToSearch.filter((lvl) => {
                const hay = `${lvl.level} ${lvl.shortLevel || ''}`.toLowerCase();
                return hay.includes(normalizedSearch);
              })
            : [];

          if (matchedTopLevels.length === 0 && matchedCourses.length === 0) {
            return children ? <div className={gridClass}>{children}</div> : null;
          }

          return (
            <div className={gridClass}>
              {matchedTopLevels.map((folder) => {
                const totalCourses = getLevelCourseCount(folder);
                return (
                  <button
                    key={`search-lvl-${folder.level}`}
                    type="button"
                    onClick={() => handleLevelClick(folder)}
                    className={tileBaseClass}
                    title={isLoggedIn ? `Open ${folder.level}` : `Sign in to open ${folder.level}`}
                  >
                    {!isLoggedIn && (
                      <span className="absolute top-2.5 right-2.5 p-1 rounded-full bg-white/80 dark:bg-black/40 text-gray-500 dark:text-gray-300">
                        <FiLock className="w-3 h-3" />
                      </span>
                    )}
                    <BlueFolderIcon count={totalCourses > 0 ? totalCourses : 2} />
                    <h3 className="mt-2 font-semibold text-gray-900 dark:text-white text-xs sm:text-sm leading-snug line-clamp-2 w-full">
                      {folder.level}
                    </h3>
                    <span className="mt-0.5 text-[10px] sm:text-[11px] text-gray-500 dark:text-gray-400">
                      {!isLoggedIn
                        ? 'Sign in required'
                        : totalCourses > 0
                          ? `${totalCourses} item${totalCourses === 1 ? '' : 's'}`
                          : '2 semesters'}
                    </span>
                  </button>
                );
              })}

              {matchedCourses.map((course) => {
                const hasUrl = Boolean(course.drive_url && course.drive_url.trim() && course.drive_url !== '#');
                return (
                  <a
                    key={`search-${course.__fullLevel}-${course.__semesterName}-${course.id || course.name}`}
                    href={isLoggedIn && hasUrl ? course.drive_url : '#'}
                    target={isLoggedIn && hasUrl ? '_blank' : '_self'}
                    rel={isLoggedIn && hasUrl ? 'noopener noreferrer' : undefined}
                    onClick={(e) => {
                      if (!guardAuth(`${course.__fullLevel} — ${course.name}`)) {
                        e.preventDefault();
                        return;
                      }
                      if (!hasUrl) {
                        e.preventDefault();
                        notify(`The Google Drive link for ${course.name} is being configured by the academic committee.`);
                      }
                    }}
                    className={tileBaseClass}
                    title={hasUrl ? `Open ${course.name} Google Drive Folder` : `${course.name} (link pending)`}
                  >
                    {!isLoggedIn ? (
                      <span className="absolute top-2.5 right-2.5 p-1 rounded-full bg-white/80 dark:bg-black/40 text-gray-500 dark:text-gray-300">
                        <FiLock className="w-3 h-3" />
                      </span>
                    ) : hasUrl ? (
                      <span className="absolute top-2.5 right-2.5 text-gray-400 dark:text-gray-500 group-hover:text-blue-500 transition-colors">
                        <FiExternalLink className="w-3 h-3" />
                      </span>
                    ) : null}

                    <BlueFolderIcon count={null} />

                    <h3 className="mt-2 font-semibold text-gray-900 dark:text-white text-xs sm:text-sm leading-snug line-clamp-2 w-full">
                      {course.name}
                    </h3>

                    <span className="mt-0.5 text-[10px] sm:text-[11px] text-gray-500 dark:text-gray-400">
                      {course.__levelLabel} &bull; {course.__shortSem} &bull; {!isLoggedIn ? 'Sign in' : hasUrl ? 'Drive' : 'Pending'}
                    </span>
                  </a>
                );
              })}
              {children}
            </div>
          );
        }

        // Case A: All Levels + All Semesters -> show top-level Level folders
        if (!hasLevelFilter && !hasSemesterFilter) {
          return (
            <div className={gridClass}>
              {folders.map((folder) => {
                const totalCourses = getLevelCourseCount(folder);
                return (
                  <button
                    key={folder.level}
                    type="button"
                    onClick={() => handleLevelClick(folder)}
                    className={tileBaseClass}
                    title={isLoggedIn ? `Open ${folder.level}` : `Sign in to open ${folder.level}`}
                  >
                    {!isLoggedIn && (
                      <span className="absolute top-2.5 right-2.5 p-1 rounded-full bg-white/80 dark:bg-black/40 text-gray-500 dark:text-gray-300">
                        <FiLock className="w-3 h-3" />
                      </span>
                    )}

                    <BlueFolderIcon count={totalCourses > 0 ? totalCourses : 2} />

                    <h3 className="mt-2 font-semibold text-gray-900 dark:text-white text-xs sm:text-sm leading-snug line-clamp-2 w-full">
                      {folder.level}
                    </h3>

                    <span className="mt-0.5 text-[10px] sm:text-[11px] text-gray-500 dark:text-gray-400">
                      {!isLoggedIn
                        ? 'Sign in required'
                        : totalCourses > 0
                          ? `${totalCourses} item${totalCourses === 1 ? '' : 's'}`
                          : '2 semesters'}
                    </span>
                  </button>
                );
              })}
              {children}
            </div>
          );
        }

        // Case B: Specific Level + All Semesters -> show that level's semester folders
        if (hasLevelFilter && !hasSemesterFilter) {
          const matchedLevel = folders.find(
            (f) => f.level.toLowerCase() === selectedLevel.toLowerCase()
          );
          if (!matchedLevel) {
            return children ? <div className={gridClass}>{children}</div> : null;
          }

          return (
            <div className={gridClass}>
              {SEMESTER_LIST.map((semesterName) => {
                const semCourses = Array.isArray(matchedLevel.semesters?.[semesterName])
                  ? matchedLevel.semesters[semesterName]
                  : [];

                return (
                  <button
                    key={`${matchedLevel.level}-${semesterName}`}
                    type="button"
                    onClick={() => {
                      if (!guardAuth(`${matchedLevel.level} — ${semesterName}`)) return;
                      window.scrollTo(0, 0);
                      navigate(`/resources/${levelToSlug(matchedLevel.level)}/${semesterToSlug(semesterName)}`);
                    }}
                    className={tileBaseClass}
                    title={`Open ${matchedLevel.level} — ${semesterName}`}
                  >
                    {!isLoggedIn && (
                      <span className="absolute top-2.5 right-2.5 p-1 rounded-full bg-white/80 dark:bg-black/40 text-gray-500 dark:text-gray-300">
                        <FiLock className="w-3 h-3" />
                      </span>
                    )}

                    <BlueFolderIcon count={semCourses.length} />

                    <h3 className="mt-2 font-semibold text-gray-900 dark:text-white text-xs sm:text-sm leading-snug line-clamp-2 w-full">
                      {semesterName}
                    </h3>

                    <span className="mt-0.5 text-[10px] sm:text-[11px] text-gray-500 dark:text-gray-400">
                      {matchedLevel.shortLevel || matchedLevel.level} &bull; {semCourses.length > 0 ? `${semCourses.length} folder${semCourses.length === 1 ? '' : 's'}` : 'Empty'}
                    </span>
                  </button>
                );
              })}
              {children}
            </div>
          );
        }

        // Case C: Semester selected (with All Levels OR a specific Level) -> show matching course folders
        const matchingLevels = hasLevelFilter
          ? folders.filter((f) => f.level.toLowerCase() === selectedLevel.toLowerCase())
          : folders;

        const matchingCourses = matchingLevels.flatMap((lvl) => {
          const list = Array.isArray(lvl.semesters?.[selectedSemester])
            ? lvl.semesters[selectedSemester]
            : [];
          return list.map((course) => ({ ...course, __levelLabel: lvl.shortLevel || lvl.level, __fullLevel: lvl.level }));
        });

        if (matchingCourses.length === 0) {
          return children ? <div className={gridClass}>{children}</div> : null;
        }

        return (
          <div className={gridClass}>
            {matchingCourses.map((course) => {
              const hasUrl = Boolean(course.drive_url && course.drive_url.trim() && course.drive_url !== '#');
              return (
                <a
                  key={`${course.__fullLevel}-${selectedSemester}-${course.id || course.name}`}
                  href={isLoggedIn && hasUrl ? course.drive_url : '#'}
                  target={isLoggedIn && hasUrl ? '_blank' : '_self'}
                  rel={isLoggedIn && hasUrl ? 'noopener noreferrer' : undefined}
                  onClick={(e) => {
                    if (!guardAuth(`${course.__fullLevel} — ${course.name}`)) {
                      e.preventDefault();
                      return;
                    }
                    if (!hasUrl) {
                      e.preventDefault();
                      notify(`The Google Drive link for ${course.name} is being configured by the academic committee.`);
                    }
                  }}
                  className={tileBaseClass}
                  title={hasUrl ? `Open ${course.name} Google Drive Folder` : `${course.name} (link pending)`}
                >
                  {!isLoggedIn ? (
                    <span className="absolute top-2.5 right-2.5 p-1 rounded-full bg-white/80 dark:bg-black/40 text-gray-500 dark:text-gray-300">
                      <FiLock className="w-3 h-3" />
                    </span>
                  ) : hasUrl ? (
                    <span className="absolute top-2.5 right-2.5 text-gray-400 dark:text-gray-500 group-hover:text-blue-500 transition-colors">
                      <FiExternalLink className="w-3 h-3" />
                    </span>
                  ) : null}

                  <BlueFolderIcon count={null} />

                  <h3 className="mt-2 font-semibold text-gray-900 dark:text-white text-xs sm:text-sm leading-snug line-clamp-2 w-full">
                    {course.name}
                  </h3>

                  <span className="mt-0.5 text-[10px] sm:text-[11px] text-gray-500 dark:text-gray-400">
                    {course.__levelLabel} &bull; {!isLoggedIn ? 'Sign in' : hasUrl ? 'Drive' : 'Pending'}
                  </span>
                </a>
              );
            })}
            {children}
          </div>
        );
      })()}

      {/* VIEW 2 & 3: /resources/:levelSlug and /resources/:levelSlug/:semesterSlug */}
      {isInsideLevel && (
        !isLoggedIn ? (
          <div className="flex flex-col items-center justify-center py-16 px-6 text-center rounded-2xl bg-gray-50 dark:bg-[#083002]/60 border border-gray-200 dark:border-[#138601]/30 space-y-3">
            <div className="w-12 h-12 rounded-xl bg-blue-500/15 text-blue-600 dark:text-blue-400 flex items-center justify-center">
              <FiLock className="w-6 h-6" />
            </div>
            <h3 className="text-base sm:text-lg font-bold text-gray-900 dark:text-white">
              Sign in required to access {activeLevelObj.level}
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
          <div className={gridClass}>
            {SEMESTER_LIST.map((semesterName) => {
              const semCourses = Array.isArray(activeLevelObj.semesters?.[semesterName])
                ? activeLevelObj.semesters[semesterName]
                : [];

              return (
                <button
                  key={semesterName}
                  type="button"
                  onClick={() => handleSemesterClick(semesterName)}
                  className={tileBaseClass}
                  title={`Open ${activeLevelObj.level} — ${semesterName}`}
                >
                  <BlueFolderIcon count={semCourses.length} />

                  <h3 className="mt-2 font-semibold text-gray-900 dark:text-white text-xs sm:text-sm leading-snug line-clamp-2 w-full">
                    {semesterName}
                  </h3>

                  <span className="mt-0.5 text-[10px] sm:text-[11px] text-gray-500 dark:text-gray-400">
                    {semCourses.length > 0
                      ? `${semCourses.length} folder${semCourses.length === 1 ? '' : 's'}`
                      : 'Empty folder'}
                  </span>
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
                <div className="flex flex-col items-center justify-center py-16 px-6 text-center rounded-2xl bg-gray-50/70 dark:bg-white/[0.04] border border-dashed border-gray-300 dark:border-white/15">
                  <FiFolder className="w-10 h-10 text-blue-500/80 mb-3" />
                  <h3 className="text-sm sm:text-base font-bold text-gray-900 dark:text-white">
                    No course folders yet for {activeLevelObj.level} &mdash; {activeSemesterName}
                  </h3>
                  <p className="text-xs text-gray-500 dark:text-gray-400 mt-1 max-w-md">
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
              <div className={gridClass}>
                {semCourses.map((course) => {
                  const hasUrl = Boolean(course.drive_url && course.drive_url.trim() && course.drive_url !== '#');
                  return (
                    <a
                      key={course.id || course.name}
                      href={hasUrl ? course.drive_url : '#'}
                      target={hasUrl ? '_blank' : '_self'}
                      rel={hasUrl ? 'noopener noreferrer' : undefined}
                      onClick={(e) => handleCourseClick(e, course)}
                      className={tileBaseClass}
                      title={hasUrl ? `Open ${course.name} Google Drive Folder` : `${course.name} (link pending)`}
                    >
                      {hasUrl && (
                        <span className="absolute top-2.5 right-2.5 text-gray-400 dark:text-gray-500 group-hover:text-blue-500 transition-colors">
                          <FiExternalLink className="w-3 h-3" />
                        </span>
                      )}

                      <BlueFolderIcon count={null} />

                      <h3 className="mt-2 font-semibold text-gray-900 dark:text-white text-xs sm:text-sm leading-snug line-clamp-2 w-full">
                        {course.name}
                      </h3>

                      <span className="mt-0.5 text-[10px] sm:text-[11px] text-gray-500 dark:text-gray-400">
                        {hasUrl ? 'Google Drive' : 'Link pending'}
                      </span>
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
