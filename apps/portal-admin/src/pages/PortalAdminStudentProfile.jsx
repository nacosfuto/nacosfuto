import React, { useEffect, useState, useMemo } from 'react';
import { useParams, useNavigate, useLocation, Link } from 'react-router-dom';
import {
  ArrowLeft,
  GraduationCap,
  MapPin,
  Award,
  Clock,
  BadgeCheck,
  Loader
} from 'lucide-react';
import PortalAdminLayout from '../components/PortalAdminLayout';
import { supabase } from '@nacos/supabase';
import {
  calculateAcademicProgression,
  getActiveAcademicSession
} from '@nacos/config/academic';

const PROFILE_FIELDS =
  'id, full_name, first_name, middle_name, last_name, surname, email, phone_number, registration_number, matric_number, department, faculty, programme, programme_duration, admission_year, institution, role, is_active, gender, date_of_birth, nationality, state_of_origin, date_of_entry, mode_of_entry, residential_address, bio, campus_zone, cloudinary_public_id, profile_photo_url, avatar_url, photo_alt, created_at, updated_at';

const PROFILE_CORE_FIELDS =
  'id, full_name, first_name, middle_name, last_name, surname, email, phone_number, registration_number, matric_number, department, faculty, programme, programme_duration, admission_year, institution, role, is_active, gender, date_of_birth, residential_address, bio, campus_zone, cloudinary_public_id, profile_photo_url, avatar_url, photo_alt, created_at, updated_at';

const VERIFIED_FIELDS =
  'id, registration_number, full_name, email, phone_number, department, faculty, level, admission_year, programme, programme_duration, academic_session, status, has_registered, is_registered, auth_user_id, registered_at, created_at, updated_at, first_name, last_name, surname, middle_name, gender';

const isUuid = (val) => typeof val === 'string' && /^[0-9a-fA-F-]{36}$/.test(val.trim());

const isMissingColumnError = (err) => {
  if (!err) return false;
  return (
    err.code === '42703' ||
    err.code === 'PGRST204' ||
    /column .* does not exist/i.test(err.message || '') ||
    /could not find the .* column/i.test(err.message || '')
  );
};

const formatStudentRecord = (dbRecord, fallback = {}) => {
  const safeFallback = fallback && typeof fallback === 'object' ? fallback : {};
  const rec = dbRecord && typeof dbRecord === 'object' ? { ...safeFallback, ...dbRecord } : safeFallback;
  if (!rec || Object.keys(rec).length === 0) return null;

  let progression = {};
  try {
    progression = calculateAcademicProgression(rec) || {};
  } catch {
    progression = {};
  }

  let extraMeta = {};
  const rawPhotoAlt = rec.photo_alt || safeFallback.photo_alt;
  if (rawPhotoAlt && typeof rawPhotoAlt === 'string' && rawPhotoAlt.trim().startsWith('{')) {
    try {
      extraMeta = JSON.parse(rawPhotoAlt);
    } catch { /* ignore */ }
  }

  const fullName = String(
    rec.full_name ||
      rec.fullName ||
      rec.name ||
      `${rec.surname || rec.last_name || ''} ${rec.first_name || ''}`.trim()
  ).trim();

  const parts = fullName ? fullName.split(/\s+/) : [];
  const surname = rec.surname || rec.last_name || (parts.length > 1 ? parts[0] : '');
  const firstName =
    rec.first_name || rec.firstName || (parts.length > 1 ? parts.slice(1).join(' ') : parts[0] || '');

  const matric = String(
    rec.registration_number || rec.matric_number || rec.matric || rec.studentId || ''
  )
    .trim()
    .toUpperCase();

  const rawDept = rec.department || rec.dept || 'Computer Science';
  const dept = typeof rawDept === 'string' ? rawDept : rawDept?.name || 'Computer Science';
  const deptCode = rec.dept_code || (String(dept).toLowerCase().includes('software') ? 'SE' : 'CSC');

  const rawAvatar =
    rec.profile_photo_url || rec.avatar_url || rec.photo_url || '';
  const avatar =
    typeof rawAvatar === 'string'
      ? rawAvatar.trim()
      : rawAvatar?.secure_url || rawAvatar?.url || rawAvatar?.src || '';

  const isGraduated = Boolean(
    progression.isGraduated ||
      rec.is_graduated ||
      String(rec.level || '').toLowerCase().startsWith('graduated') ||
      String(rec.status || '').toLowerCase() === 'graduated'
  );

  const currentLevel = progression.levelString || rec.current_level || rec.level || '100 Level';
  const graduationYear =
    progression.expectedGraduationYear || rec.graduation_year || rec.expected_graduation_year || '';

  const rawSession = progression.academicSession || rec.academic_session;
  const cleanSession =
    typeof rawSession === 'string'
      ? rawSession
      : rawSession?.sessionName || rawSession?.session || getActiveAcademicSession();

  const rawGender = rec.gender || extraMeta.gender || 'M';
  const cleanGender =
    String(rawGender).toUpperCase().startsWith('F') ||
    String(rawGender).toLowerCase() === 'female'
      ? 'F'
      : 'M';

  return {
    id: rec.id || matric,
    surname: String(surname || ''),
    firstName: String(firstName || ''),
    full_name: fullName || `${surname} ${firstName}`.trim() || 'Student',
    matric,
    registration_number: matric,
    dept_code: deptCode,
    dept,
    department: dept,
    programme: String(rec.programme || 'B.Tech Computer Science'),
    faculty: String(rec.faculty || 'School of Information & Communication Tech (SICT)'),
    email: String(rec.email || ''),
    phone: String(rec.phone_number || rec.phone || ''),
    dob: String(rec.date_of_birth || extraMeta.dob || rec.dob || ''),
    address: String(rec.residential_address || extraMeta.address || rec.address || ''),
    bio: String(rec.bio || extraMeta.bio || ''),
    institution: String(
      rec.institution ||
        rec.university ||
        'FEDERAL UNIVERSITY OF TECHNOLOGY, OWERRI, IMO STATE'
    ),
    level: currentLevel,
    current_level: currentLevel,
    admission_year: progression.admissionYear || rec.admission_year || '',
    programme_duration: progression.programmeDuration || rec.programme_duration || 5,
    is_graduated: isGraduated,
    status: isGraduated ? 'Graduated' : rec.status || 'Active',
    graduation_year: graduationYear,
    class_of: progression.classOf || graduationYear,
    class_of_display:
      progression.classOfDisplay || (graduationYear ? `Class of ${graduationYear}` : ''),
    academic_session: cleanSession,
    zone: String(rec.campus_zone || rec.zone || extraMeta.zone || 'South East'),
    nationality: String(rec.nationality || extraMeta.nationality || 'NIGERIAN').toUpperCase(),
    state_of_origin: String(rec.state_of_origin || extraMeta.state_of_origin || '').toUpperCase(),
    date_of_entry: String(
      rec.date_of_entry ||
        extraMeta.date_of_entry ||
        (progression.admissionYear
          ? `${progression.admissionYear}/${Number(progression.admissionYear) + 1}`
          : '')
    ).trim(),
    mode_of_entry: String(rec.mode_of_entry || extraMeta.mode_of_entry || 'UTME').trim(),
    gender: cleanGender,
    avatar_url: avatar,
    role: isGraduated ? 'Alumni Member' : rec.role || 'Student Member',
    is_active:
      rec.is_active !== false &&
      rec.status !== 'suspended' &&
      rec.status !== 'deactivated',
    is_registered: Boolean(
      dbRecord?.__isProfile ||
        rec.has_registered ||
        rec.is_registered ||
        rec.registered_at ||
        rec._hasProfileAccount
    )
  };
};

const PortalAdminStudentProfile = () => {
  const { identifier } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const stateStudent = location.state?.student || null;

  const [rawRecord, setRawRecord] = useState(stateStudent);
  const [isLoading, setIsLoading] = useState(!stateStudent);
  const [isSyncing, setIsSyncing] = useState(true);
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const rawTarget = decodeURIComponent(identifier || '').trim();
    if (!rawTarget && !stateStudent) {
      setNotFound(true);
      setIsLoading(false);
      setIsSyncing(false);
      return undefined;
    }

    const fetchStudent = async () => {
      setIsSyncing(true);
      let foundProfile = null;
      let foundRoster = null;

      if (supabase) {
        // 1. Live lookup on public.profiles
        const pFilters = [];
        if (rawTarget) {
          pFilters.push(`registration_number.ilike.${rawTarget}`);
          pFilters.push(`matric_number.ilike.${rawTarget}`);
          if (rawTarget.includes('@')) pFilters.push(`email.ilike.${rawTarget}`);
          if (isUuid(rawTarget)) pFilters.push(`id.eq.${rawTarget}`);
        }
        if (stateStudent?.email) pFilters.push(`email.ilike.${String(stateStudent.email).trim()}`);
        if (isUuid(stateStudent?.auth_user_id)) pFilters.push(`id.eq.${stateStudent.auth_user_id.trim()}`);
        if (isUuid(stateStudent?.id)) pFilters.push(`id.eq.${stateStudent.id.trim()}`);

        const uniqueProfileFilters = [...new Set(pFilters)];
        if (uniqueProfileFilters.length > 0) {
          try {
            let res = await supabase
              .from('profiles')
              .select(PROFILE_FIELDS)
              .or(uniqueProfileFilters.join(','))
              .limit(1)
              .maybeSingle();

            if (res.error && isMissingColumnError(res.error)) {
              res = await supabase
                .from('profiles')
                .select(PROFILE_CORE_FIELDS)
                .or(uniqueProfileFilters.join(','))
                .limit(1)
                .maybeSingle();
            }

            if (!res.error && res.data) {
              foundProfile = { ...res.data, __isProfile: true };
            }
          } catch (err) {
            console.warn('Admin student profile fetch warning:', err);
          }
        }

        // 2. Fallback lookup on public.verified_students
        if (!foundProfile && rawTarget) {
          try {
            const vFilters = [`registration_number.ilike.${rawTarget}`];
            if (rawTarget.includes('@')) vFilters.push(`email.ilike.${rawTarget}`);
            if (isUuid(rawTarget)) vFilters.push(`id.eq.${rawTarget}`);

            const { data, error } = await supabase
              .from('verified_students')
              .select(VERIFIED_FIELDS)
              .or(vFilters.join(','))
              .limit(1)
              .maybeSingle();

            if (!error && data) {
              foundRoster = data;
            }
          } catch { /* ignore */ }
        }
      }

      if (cancelled) return;

      if (foundProfile) {
        setRawRecord(foundProfile);
        setNotFound(false);
      } else if (foundRoster) {
        setRawRecord(foundRoster);
        setNotFound(false);
      } else if (!stateStudent) {
        setNotFound(true);
      }

      setIsLoading(false);
      setIsSyncing(false);
    };

    fetchStudent();
    return () => {
      cancelled = true;
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [identifier]);

  const user = useMemo(
    () => formatStudentRecord(rawRecord, stateStudent || {}),
    [rawRecord, stateStudent]
  );

  const displayName = user?.full_name || 'Student';
  const displayMatric = user?.matric || user?.registration_number || '';
  const avatarUrl = user?.avatar_url || '';
  const displayInitials = displayName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0])
    .join('')
    .toUpperCase() || 'ST';

  const readonlyInputClass =
    'w-full px-4 py-2.5 text-xs sm:text-sm rounded-lg border border-gray-200 dark:border-[#138601]/40 bg-gray-50/70 dark:bg-[#041801]/60 text-gray-700 dark:text-gray-200 cursor-default';
  const lockedInputClass =
    'w-full px-4 py-2.5 text-xs sm:text-sm rounded-lg border border-gray-200 dark:border-[#138601]/30 bg-gray-100/80 dark:bg-[#041801]/80 text-gray-600 dark:text-gray-300 cursor-default select-text';

  return (
    <PortalAdminLayout
      title="Student Profile"
      subtitle="Exact student portal profile view (read-only)"
    >
      <div className="space-y-6 pb-8">
        {/* Back Navigation */}
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <button
            type="button"
            onClick={() => navigate('/students')}
            className="inline-flex items-center gap-2 text-xs sm:text-sm font-semibold text-[#138601] dark:text-[#4bd043] hover:underline cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Student Roster</span>
          </button>

          {isSyncing && user && (
            <span className="inline-flex items-center gap-1.5 text-xs text-gray-500 dark:text-green-200/70">
              <Loader className="w-3.5 h-3.5 animate-spin text-[#138601]" />
              <span>Syncing latest profile...</span>
            </span>
          )}
        </div>

        {isLoading ? (
          <div className="flex flex-col items-center justify-center py-20 bg-white dark:bg-[#083002] rounded-xl border border-gray-200/80 dark:border-[#138601]/30">
            <Loader className="w-7 h-7 animate-spin text-[#138601] dark:text-[#4bd043] mb-3" />
            <p className="text-sm text-gray-600 dark:text-green-200/70">Loading student profile...</p>
          </div>
        ) : notFound || !user ? (
          <div className="bg-white dark:bg-[#083002] rounded-xl border border-gray-200/80 dark:border-[#138601]/30 p-10 text-center space-y-3">
            <h2 className="text-lg font-bold text-gray-900 dark:text-white">Student Not Found</h2>
            <p className="text-xs sm:text-sm text-gray-500 dark:text-green-200/70">
              Could not locate a student profile matching <span className="font-mono font-semibold">{decodeURIComponent(identifier || '')}</span>.
            </p>
            <Link
              to="/students"
              className="inline-flex items-center gap-2 mt-2 px-5 py-2 rounded-lg text-xs font-semibold bg-[#138601] hover:bg-[#0f6c01] text-white transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Return to Student Roster</span>
            </Link>
          </div>
        ) : (
          <>
            {/* ─── Top Header Card (matches Student Portal Profile.jsx) ─── */}
            <div className="bg-white dark:bg-[#083002] rounded-xl border border-gray-200/80 dark:border-[#138601]/30 p-4 sm:p-6 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4 sm:gap-6">
              <div className="flex flex-col sm:flex-row items-center sm:items-start text-center sm:text-left gap-4 sm:gap-5 w-full md:w-auto">
                {/* Avatar */}
                <div className="relative shrink-0 w-20 h-20 sm:w-24 sm:h-24 rounded-full overflow-hidden border-2 border-[#138601]/30 bg-gray-100 dark:bg-[#041801] shadow-xs">
                  {avatarUrl ? (
                    <img
                      key={avatarUrl}
                      src={avatarUrl}
                      alt={displayName}
                      className="w-full h-full object-cover"
                      onError={(e) => {
                        e.target.onerror = null;
                        e.target.style.display = 'none';
                        if (e.target.nextSibling) e.target.nextSibling.style.display = 'flex';
                      }}
                    />
                  ) : null}
                  <div
                    className={`w-full h-full flex items-center justify-center bg-[#138601] text-white font-bold text-2xl ${avatarUrl ? 'hidden' : ''}`}
                  >
                    {displayInitials}
                  </div>
                </div>

                {/* Student Name, ID & Badges */}
                <div className="space-y-1.5 min-w-0 w-full sm:w-auto">
                  <div className="flex items-center justify-center sm:justify-start gap-2 flex-wrap">
                    <h2 className="text-xl sm:text-2xl font-bold text-gray-900 dark:text-white leading-tight break-words">
                      {displayName}
                    </h2>
                  </div>

                  <p className="text-xs sm:text-sm font-semibold text-gray-500 dark:text-green-200/80 font-mono break-words">
                    {displayMatric} • {user.dept_code || 'CSC'} • {user.programme}
                  </p>

                  {/* Badges Row */}
                  <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 pt-1 text-xs">
                    {user.is_graduated || String(user.level || '').toLowerCase().startsWith('graduated') || String(user.status || '').toLowerCase() === 'graduated' ? (
                      <span className="px-2.5 py-1 rounded-md text-xs font-bold border border-purple-300 dark:border-purple-600/40 text-purple-800 dark:text-purple-300 bg-purple-50 dark:bg-purple-950/40 flex items-center gap-1.5 shadow-xs">
                        <Award className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400" />
                        <span>Graduated • {user.class_of_display || `Class of ${user.class_of || user.graduation_year || '2026'}`}</span>
                      </span>
                    ) : (
                      <>
                        <span className="px-2.5 py-1 rounded-md text-xs font-semibold border border-green-200 dark:border-[#138601]/40 text-[#138601] dark:text-[#4bd043] bg-green-50/60 dark:bg-[#138601]/10 flex items-center gap-1.5">
                          <GraduationCap className="w-3.5 h-3.5 shrink-0" />
                          <span>{user.level || user.current_level || '100 Level'}</span>
                        </span>
                        <span className="px-2.5 py-1 rounded-md text-xs font-medium border border-gray-200 dark:border-white/10 text-gray-600 dark:text-gray-300 bg-gray-50 dark:bg-white/5">
                          Session: {user.academic_session}
                        </span>
                      </>
                    )}

                    <span className="text-xs font-semibold uppercase tracking-wide text-[#138601] dark:text-[#4bd043] flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate max-w-[220px] sm:max-w-xs">{user.institution}</span>
                    </span>

                    <span className="px-2.5 py-1 rounded-md border border-green-200 dark:border-[#138601]/40 text-xs font-bold text-[#138601] dark:text-[#4bd043]">
                      {user.gender === 'F' ? 'Female (F)' : 'Male (M)'}
                    </span>
                  </div>
                </div>
              </div>

              {/* Registration Status Badge & Results Shortcut */}
              <div className="flex items-center justify-center sm:justify-end gap-2 pt-2 md:pt-0 border-t md:border-t-0 border-gray-100 dark:border-[#138601]/20 shrink-0 flex-wrap">
                {displayMatric && (
                  <Link
                    to={`/results/${encodeURIComponent(displayMatric)}`}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold bg-[#138601] hover:bg-[#0f6c01] text-white transition-colors shadow-xs"
                  >
                    <GraduationCap className="w-4 h-4" />
                    <span>View &amp; Enter Results</span>
                  </Link>
                )}
                {user.is_registered ? (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-green-100 dark:bg-green-950/50 text-green-800 dark:text-green-300 border border-green-200 dark:border-green-800/40">
                    <BadgeCheck className="w-4 h-4 text-green-600 dark:text-green-400" />
                    <span>Registered Profile</span>
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800/40">
                    <Clock className="w-4 h-4" />
                    <span>Pending Sign-up</span>
                  </span>
                )}
              </div>
            </div>

            {/* ─── Two-Column Cards (exact same order & fields as Student Portal Profile.jsx) ─── */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Card 1: Personal Information */}
              <div className="bg-white dark:bg-[#083002] rounded-xl border border-gray-200/80 dark:border-[#138601]/30 p-5 sm:p-6 shadow-xs space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-base sm:text-lg font-bold text-gray-900 dark:text-white">Personal Information</h3>
                    <p className="text-xs sm:text-sm text-gray-500 dark:text-green-200/70 mt-0.5">Student bio-data and contact records</p>
                  </div>
                  <span className="text-[11px] text-gray-400 dark:text-green-200/60 font-mono">
                    View Mode
                  </span>
                </div>

                <div className="space-y-3.5 pt-2">
                  {/* Surname & First Name */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="text-xs font-semibold text-gray-700 dark:text-green-200 block mb-1.5">Surname</label>
                      <input type="text" value={user.surname} readOnly className={lockedInputClass} />
                    </div>
                    <div>
                      <label className="text-xs font-semibold text-gray-700 dark:text-green-200 block mb-1.5">First Name</label>
                      <input type="text" value={user.firstName} readOnly className={lockedInputClass} />
                    </div>
                  </div>

                  {/* Email Address */}
                  <div>
                    <label className="text-xs font-semibold text-gray-700 dark:text-green-200 block mb-1.5">Email Address</label>
                    <input type="email" value={user.email} readOnly placeholder="Not provided" className={`${readonlyInputClass} font-mono`} />
                  </div>

                  {/* Phone Number & Gender */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="text-xs font-semibold text-gray-700 dark:text-green-200 block mb-1.5">Phone Number</label>
                      <input type="tel" value={user.phone} readOnly placeholder="Not provided" className={readonlyInputClass} />
                    </div>
                    <div>
                      <label className="text-xs font-semibold text-gray-700 dark:text-green-200 block mb-1.5">Gender</label>
                      <input type="text" value={user.gender === 'F' ? 'Female (F)' : 'Male (M)'} readOnly className={`${readonlyInputClass} font-medium`} />
                    </div>
                  </div>

                  {/* Date of Birth */}
                  <div>
                    <label className="text-xs font-semibold text-gray-700 dark:text-green-200 block mb-1.5">Date of Birth</label>
                    <input type="text" value={user.dob} readOnly placeholder="Not provided" className={readonlyInputClass} />
                  </div>

                  {/* Nationality & State of Origin */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="text-xs font-semibold text-gray-700 dark:text-green-200 block mb-1.5">Nationality</label>
                      <input type="text" value={user.nationality || 'NIGERIAN'} readOnly className={readonlyInputClass} />
                    </div>
                    <div>
                      <label className="text-xs font-semibold text-gray-700 dark:text-green-200 block mb-1.5">State of Origin</label>
                      <input type="text" value={user.state_of_origin} readOnly placeholder="Not provided" className={`${readonlyInputClass} font-medium`} />
                    </div>
                  </div>

                  {/* Residential Address */}
                  <div>
                    <label className="text-xs font-semibold text-gray-700 dark:text-green-200 block mb-1.5">Residential Address</label>
                    <input type="text" value={user.address} readOnly placeholder="Not provided" className={readonlyInputClass} />
                  </div>

                  {/* Student Bio */}
                  <div>
                    <label className="text-xs font-semibold text-gray-700 dark:text-green-200 block mb-1.5">Student Bio</label>
                    <textarea
                      rows={3}
                      value={user.bio}
                      readOnly
                      placeholder="No bio provided"
                      className={`${readonlyInputClass} resize-y`}
                    />
                  </div>
                </div>
              </div>

              {/* Card 2: Academic Information */}
              <div className="bg-white dark:bg-[#083002] rounded-xl border border-gray-200/80 dark:border-[#138601]/30 p-5 sm:p-6 shadow-xs space-y-4">
                <div>
                  <h3 className="text-base sm:text-lg font-bold text-gray-900 dark:text-white">Academic Information</h3>
                  <p className="text-xs sm:text-sm text-gray-500 dark:text-green-200/70 mt-0.5">Verified Departmental enrollment records</p>
                </div>

                <div className="space-y-3.5 pt-2">
                  {/* Institution */}
                  <div>
                    <label className="text-xs font-semibold text-gray-700 dark:text-green-200 block mb-1.5">Institution</label>
                    <input type="text" value={user.institution} readOnly className={lockedInputClass} />
                  </div>

                  {/* Registration Number / Student ID */}
                  <div>
                    <label className="text-xs font-semibold text-gray-700 dark:text-green-200 block mb-1.5">Registration Number / Student ID</label>
                    <input type="text" value={displayMatric} readOnly className={`${lockedInputClass} font-mono font-semibold`} />
                  </div>

                  {/* Academic Level & Progression */}
                  {user.is_graduated || user.level === 'Graduated' ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="text-xs font-semibold text-gray-700 dark:text-green-200 block mb-1.5">Academic Status</label>
                        <div className="px-3.5 py-2.5 rounded-lg border border-purple-200 dark:border-purple-800/40 bg-purple-50 dark:bg-purple-950/40 font-bold text-xs text-purple-700 dark:text-purple-300 flex items-center gap-2">
                          <Award className="w-4 h-4 text-purple-500 shrink-0" />
                          <span>Status: Graduated</span>
                        </div>
                      </div>
                      <div>
                        <label className="text-xs font-semibold text-gray-700 dark:text-green-200 block mb-1.5">Cohort Graduation</label>
                        <div className="px-3.5 py-2.5 rounded-lg border border-amber-200 dark:border-amber-800/40 bg-amber-50 dark:bg-amber-950/40 font-bold text-xs text-amber-800 dark:text-amber-300">
                          {user.class_of_display || `Class of ${user.class_of || user.graduation_year}`}
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="text-xs font-semibold text-gray-700 dark:text-green-200 block mb-1.5">Current Academic Level</label>
                        <div className="px-3.5 py-2.5 rounded-lg border border-gray-200 dark:border-[#138601]/40 bg-gray-50/80 dark:bg-[#041801]/80 text-gray-900 dark:text-white font-bold text-xs flex items-center gap-2">
                          <GraduationCap className="w-4 h-4 text-[#138601] shrink-0" />
                          <span>Level: {user.level || user.current_level}</span>
                        </div>
                      </div>
                      <div>
                        <label className="text-xs font-semibold text-gray-700 dark:text-green-200 block mb-1.5">Academic Session</label>
                        <div className="px-3.5 py-2.5 rounded-lg border border-gray-200 dark:border-[#138601]/40 bg-gray-50/80 dark:bg-[#041801]/80 text-gray-900 dark:text-white font-semibold text-xs flex items-center gap-2">
                          <span>Session: {user.academic_session}</span>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Department */}
                  <div>
                    <label className="text-xs font-semibold text-gray-700 dark:text-green-200 block mb-1.5">Department</label>
                    <input type="text" value={user.dept || user.department || 'Department of Computer Science'} readOnly className={lockedInputClass} />
                  </div>

                  {/* Date of Entry & Mode of Entry */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="text-xs font-semibold text-gray-700 dark:text-green-200 block mb-1.5">Date of Entry</label>
                      <input type="text" value={user.date_of_entry} readOnly placeholder="Not provided" className={readonlyInputClass} />
                    </div>
                    <div>
                      <label className="text-xs font-semibold text-gray-700 dark:text-green-200 block mb-1.5">Mode of Entry</label>
                      <input type="text" value={user.mode_of_entry || 'UTME'} readOnly className={`${readonlyInputClass} font-medium`} />
                    </div>
                  </div>

                  {/* Geopolitical Zone / Origin */}
                  <div>
                    <label className="text-xs font-semibold text-gray-700 dark:text-green-200 block mb-1.5">
                      Geopolitical Zone / Origin
                    </label>
                    <input type="text" value={user.zone || 'South East'} readOnly className={`${readonlyInputClass} font-medium`} />
                  </div>

                  {/* Faculty & Programme Readonly Footprint */}
                  <div className="pt-2 border-t border-gray-100 dark:border-[#138601]/20 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <div className="p-2.5 rounded-lg bg-gray-50 dark:bg-[#041801]/50 border border-gray-200/60 dark:border-[#138601]/20">
                      <span className="text-[10px] text-gray-400 dark:text-green-200/60 uppercase font-bold block">Faculty</span>
                      <span className="font-semibold text-gray-800 dark:text-gray-200 block truncate">{user.faculty}</span>
                    </div>
                    <div className="p-2.5 rounded-lg bg-gray-50 dark:bg-[#041801]/50 border border-gray-200/60 dark:border-[#138601]/20">
                      <span className="text-[10px] text-gray-400 dark:text-green-200/60 uppercase font-bold block">Programme</span>
                      <span className="font-semibold text-gray-800 dark:text-gray-200 block truncate">{user.programme}</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </>
        )}
      </div>
    </PortalAdminLayout>
  );
};

export default PortalAdminStudentProfile;
