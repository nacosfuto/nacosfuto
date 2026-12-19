import React, { useEffect, useMemo, useState } from 'react';
import {
  X,
  User,
  Mail,
  Phone,
  MapPin,
  Calendar,
  GraduationCap,
  Building2,
  BadgeCheck,
  Clock,
  Globe,
  FileText,
  ShieldCheck,
  Award,
  Loader,
  Edit,
  Copy,
  Check
} from 'lucide-react';
import { ModalTransition } from '@nacos/animations';
import { supabase } from '@nacos/supabase';
import { calculateAcademicProgression } from '@nacos/config/academic';

const PROFILE_VIEW_FIELDS =
  'id, first_name, middle_name, last_name, surname, full_name, registration_number, matric_number, admission_year, email, phone_number, programme, department, faculty, programme_duration, institution, role, is_active, gender, date_of_birth, nationality, state_of_origin, date_of_entry, mode_of_entry, residential_address, bio, campus_zone, created_at, updated_at, cloudinary_public_id, profile_photo_url, avatar_url, photo_alt';

const PROFILE_VIEW_CORE_FIELDS =
  'id, first_name, middle_name, last_name, surname, full_name, registration_number, matric_number, admission_year, email, phone_number, programme, department, faculty, programme_duration, institution, role, is_active, gender, date_of_birth, residential_address, bio, campus_zone, created_at, updated_at, cloudinary_public_id, profile_photo_url, avatar_url, photo_alt';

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

const parseExtraMeta = (photoAlt) => {
  if (!photoAlt || typeof photoAlt !== 'string') return {};
  const trimmed = photoAlt.trim();
  if (!trimmed.startsWith('{')) return {};
  try {
    const parsed = JSON.parse(trimmed);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
};

const formatDate = (value) => {
  if (!value) return null;
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return String(value);
  return parsed.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  });
};

const formatGender = (value) => {
  if (!value) return null;
  const clean = String(value).trim().toLowerCase();
  if (clean === 'm' || clean === 'male') return 'Male';
  if (clean === 'f' || clean === 'female') return 'Female';
  return String(value);
};

const getInitials = (name) => {
  if (!name) return 'ST';
  const parts = String(name).trim().split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
};

const InfoItem = ({ label, value, mono = false, icon: Icon }) => {
  const hasValue = value !== null && value !== undefined && String(value).trim() !== '';
  return (
    <div className="p-2.5 rounded-lg bg-gray-50/80 dark:bg-[#041801]/60 border border-gray-100 dark:border-[#138601]/15">
      <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-gray-500 dark:text-green-200/60 mb-1">
        {Icon && <Icon className="w-3 h-3 opacity-80" />}
        <span>{label}</span>
      </div>
      <div
        className={`text-xs break-words ${
          hasValue
            ? `font-semibold text-gray-900 dark:text-white ${mono ? 'font-mono' : ''}`
            : 'italic text-gray-400 dark:text-green-200/40 font-normal'
        }`}
      >
        {hasValue ? value : 'Not provided'}
      </div>
    </div>
  );
};

const StudentProfileModal = ({ isOpen, student, onClose, onEdit }) => {
  const [liveProfile, setLiveProfile] = useState(null);
  const [isLoadingLive, setIsLoadingLive] = useState(false);
  const [copiedReg, setCopiedReg] = useState(false);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && isOpen) onClose?.();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  useEffect(() => {
    let cancelled = false;
    setLiveProfile(null);

    if (!isOpen || !student || !supabase) return undefined;

    const reg = String(student.registration_number || student.matric_number || '').trim();
    const email = String(student.email || '').trim();
    const filters = [];
    if (reg) {
      filters.push(`registration_number.ilike.${reg}`);
      filters.push(`matric_number.ilike.${reg}`);
    }
    if (isUuid(student.auth_user_id)) filters.push(`id.eq.${student.auth_user_id.trim()}`);
    if (isUuid(student.id)) filters.push(`id.eq.${student.id.trim()}`);
    if (email) filters.push(`email.ilike.${email}`);

    if (filters.length === 0) return undefined;

    const fetchLiveProfile = async () => {
      setIsLoadingLive(true);
      try {
        let res = await supabase
          .from('profiles')
          .select(PROFILE_VIEW_FIELDS)
          .or(filters.join(','))
          .limit(1)
          .maybeSingle();

        if (res.error && isMissingColumnError(res.error)) {
          res = await supabase
            .from('profiles')
            .select(PROFILE_VIEW_CORE_FIELDS)
            .or(filters.join(','))
            .limit(1)
            .maybeSingle();
        }

        if (!cancelled && !res.error && res.data) {
          setLiveProfile(res.data);
        }
      } catch {
        // Keep displaying the passed roster/account data gracefully
      } finally {
        if (!cancelled) setIsLoadingLive(false);
      }
    };

    fetchLiveProfile();
    return () => {
      cancelled = true;
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, student?.id, student?.registration_number, student?.email]);

  const merged = useMemo(() => {
    if (!student) return null;
    const base = { ...student, ...(liveProfile || {}) };
    const extraMeta = parseExtraMeta(base.photo_alt);
    const progression = calculateAcademicProgression(base);

    const fullName =
      base.full_name ||
      [base.surname || base.last_name, base.first_name, base.middle_name].filter(Boolean).join(' ') ||
      'Unnamed Student';

    const photoUrl =
      base.profile_photo_url ||
      base.avatar_url ||
      base.photo_url ||
      null;

    const isRegistered = Boolean(
      liveProfile ||
      student.has_registered ||
      student.is_registered ||
      student.registered_at ||
      student._hasProfileAccount
    );

    const isGraduated = Boolean(
      base.is_graduated ||
      progression.isGraduated ||
      String(base.level || '').toLowerCase().startsWith('graduated') ||
      String(student.status || '').toLowerCase() === 'graduated'
    );

    const isActive =
      base.is_active !== false &&
      student.status !== 'suspended' &&
      student.status !== 'deactivated';

    return {
      ...base,
      full_name: fullName,
      registration_number: base.registration_number || base.matric_number || '',
      surname: base.surname || base.last_name || '',
      first_name: base.first_name || '',
      middle_name: base.middle_name || '',
      gender: formatGender(base.gender || extraMeta.gender || base.sex),
      date_of_birth: formatDate(base.date_of_birth || extraMeta.dob || base.dob),
      nationality: base.nationality || extraMeta.nationality || null,
      state_of_origin: base.state_of_origin || extraMeta.state_of_origin || null,
      date_of_entry: base.date_of_entry || extraMeta.date_of_entry || null,
      mode_of_entry: base.mode_of_entry || extraMeta.mode_of_entry || null,
      campus_zone: base.campus_zone || base.zone || extraMeta.zone || null,
      residential_address: base.residential_address || extraMeta.address || null,
      bio: base.bio || extraMeta.bio || null,
      phone_number: base.phone_number || base.phone || null,
      level_display: base.current_level || base.level || progression.levelString || null,
      admission_year: base.admission_year || progression.admissionYear || null,
      expected_graduation_year: base.expected_graduation_year || base.graduation_year || progression.expectedGraduationYear || null,
      programme_duration: base.programme_duration || progression.programmeDuration || null,
      academic_session: base.academic_session || progression.academicSession || null,
      photoUrl,
      isRegistered,
      isGraduated,
      isActive,
      hasLiveProfile: Boolean(liveProfile)
    };
  }, [student, liveProfile]);

  const handleCopyReg = () => {
    if (!merged?.registration_number) return;
    navigator.clipboard?.writeText(merged.registration_number);
    setCopiedReg(true);
    setTimeout(() => setCopiedReg(false), 1800);
  };

  return (
    <ModalTransition
      isOpen={Boolean(isOpen && merged)}
      onClose={onClose}
      backdropClassName="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
      panelClassName="relative w-full max-w-2xl max-h-[88vh] flex flex-col rounded-2xl bg-white dark:bg-[#083002] border border-gray-200 dark:border-[#138601]/30 shadow-2xl overflow-hidden"
    >
      {merged && (
        <>
          {/* Header */}
          <div className="px-6 py-5 border-b border-gray-100 dark:border-[#138601]/25 bg-gray-50/70 dark:bg-[#041801]/70 shrink-0">
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-4 min-w-0">
                {merged.photoUrl ? (
                  <img
                    src={merged.photoUrl}
                    alt={merged.full_name}
                    className="w-14 h-14 rounded-xl object-cover border-2 border-[#138601]/30 shrink-0 bg-gray-100 dark:bg-[#041801]"
                  />
                ) : (
                  <div className="w-14 h-14 rounded-xl bg-[#138601]/15 dark:bg-[#138601]/25 border border-[#138601]/30 flex items-center justify-center text-[#138601] dark:text-[#4bd043] font-bold text-lg shrink-0">
                    {getInitials(merged.full_name)}
                  </div>
                )}

                <div className="min-w-0 space-y-1">
                  <h2 className="text-base sm:text-lg font-bold text-gray-900 dark:text-white truncate">
                    {merged.full_name}
                  </h2>

                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    {merged.registration_number && (
                      <button
                        type="button"
                        onClick={handleCopyReg}
                        title="Copy registration number"
                        className="inline-flex items-center gap-1 font-mono font-semibold text-gray-600 dark:text-green-100/80 hover:text-[#138601] dark:hover:text-[#4bd043] transition-colors cursor-pointer"
                      >
                        <span>{merged.registration_number}</span>
                        {copiedReg ? <Check className="w-3 h-3 text-green-600" /> : <Copy className="w-3 h-3 opacity-60" />}
                      </button>
                    )}

                    {merged.level_display && (
                      <span className="px-2 py-0.5 rounded font-bold text-[10px] bg-[#138601]/10 text-[#138601] dark:text-[#4bd043] border border-[#138601]/20">
                        {merged.level_display}
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                    {merged.isRegistered ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-green-100 dark:bg-green-950/50 text-green-800 dark:text-green-300 border border-green-200 dark:border-green-800/40">
                        <BadgeCheck className="w-3 h-3" />
                        <span>Registered Profile</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800/40">
                        <Clock className="w-3 h-3" />
                        <span>Pending Sign-up</span>
                      </span>
                    )}

                    {merged.isGraduated ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-purple-100 dark:bg-purple-950/50 text-purple-800 dark:text-purple-300 border border-purple-200 dark:border-purple-800/40">
                        <Award className="w-3 h-3" />
                        <span>Graduated</span>
                      </span>
                    ) : (
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold ${
                          merged.isActive
                            ? 'bg-emerald-100 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300'
                            : 'bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-300'
                        }`}
                      >
                        {merged.isActive ? 'Active' : 'Suspended'}
                      </span>
                    )}

                    {isLoadingLive && (
                      <span className="inline-flex items-center gap-1 text-[10px] text-gray-500 dark:text-green-200/60">
                        <Loader className="w-3 h-3 animate-spin" />
                        <span>Syncing profile...</span>
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label="Close student profile"
                className="p-1.5 rounded-lg text-gray-400 hover:text-gray-700 dark:hover:text-white hover:bg-gray-200/60 dark:hover:bg-[#138601]/20 transition-colors shrink-0 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Scrollable Body */}
          <div className="p-6 overflow-y-auto space-y-5 flex-1" data-lenis-prevent="true">
            {!merged.isRegistered && !isLoadingLive && (
              <div className="p-3 rounded-lg bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200/80 dark:border-amber-800/40 text-xs text-amber-800 dark:text-amber-200 flex items-start gap-2">
                <Clock className="w-4 h-4 shrink-0 mt-0.5" />
                <span>
                  This student is on the verified roster but has not completed portal registration yet. Only roster details are shown below.
                </span>
              </div>
            )}

            {/* Personal Particulars */}
            <section className="space-y-2.5">
              <h3 className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#138601] dark:text-[#4bd043]">
                <User className="w-3.5 h-3.5" />
                <span>Personal Particulars</span>
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <InfoItem label="Surname" value={merged.surname} />
                <InfoItem label="First Name" value={merged.first_name} />
                <InfoItem label="Middle Name" value={merged.middle_name} />
                <InfoItem label="Gender" value={merged.gender} />
                <InfoItem label="Date of Birth" value={merged.date_of_birth} icon={Calendar} />
                <InfoItem label="Nationality" value={merged.nationality} icon={Globe} />
                <InfoItem label="State of Origin" value={merged.state_of_origin} icon={MapPin} />
                <InfoItem label="Role" value={merged.role || 'Student Member'} icon={ShieldCheck} />
              </div>
            </section>

            {/* Contact Details */}
            <section className="space-y-2.5">
              <h3 className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#138601] dark:text-[#4bd043]">
                <Mail className="w-3.5 h-3.5" />
                <span>Contact Information</span>
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <InfoItem label="Email Address" value={merged.email} icon={Mail} />
                <InfoItem label="Phone Number" value={merged.phone_number} icon={Phone} mono />
                <InfoItem label="Campus Zone" value={merged.campus_zone} icon={MapPin} />
                <InfoItem label="Residential Address" value={merged.residential_address} icon={MapPin} />
              </div>
            </section>

            {/* Academic Information */}
            <section className="space-y-2.5">
              <h3 className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#138601] dark:text-[#4bd043]">
                <GraduationCap className="w-3.5 h-3.5" />
                <span>Academic Information</span>
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <InfoItem label="Registration No." value={merged.registration_number} mono />
                <InfoItem label="Department" value={merged.department} icon={Building2} />
                <InfoItem label="Programme" value={merged.programme} />
                <InfoItem label="Faculty" value={merged.faculty} />
                <InfoItem label="Current Level" value={merged.level_display} />
                <InfoItem label="Academic Session" value={merged.academic_session} mono />
                <InfoItem label="Admission Year" value={merged.admission_year} mono />
                <InfoItem label="Date of Entry" value={merged.date_of_entry} icon={Calendar} />
                <InfoItem label="Mode of Entry" value={merged.mode_of_entry} />
                <InfoItem
                  label="Programme Duration"
                  value={merged.programme_duration ? `${merged.programme_duration} Years` : null}
                />
                <InfoItem label="Expected Graduation" value={merged.expected_graduation_year} mono />
                <InfoItem label="Institution" value={merged.institution || 'FUTO'} />
              </div>
            </section>

            {/* Bio */}
            {merged.bio && (
              <section className="space-y-2">
                <h3 className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#138601] dark:text-[#4bd043]">
                  <FileText className="w-3.5 h-3.5" />
                  <span>Bio</span>
                </h3>
                <div className="p-3 rounded-lg bg-gray-50/80 dark:bg-[#041801]/60 border border-gray-100 dark:border-[#138601]/15 text-xs text-gray-700 dark:text-green-100/90 leading-relaxed whitespace-pre-wrap">
                  {merged.bio}
                </div>
              </section>
            )}

            {/* Timestamps */}
            {(merged.registered_at || merged.created_at || merged.updated_at) && (
              <div className="pt-2 border-t border-gray-100 dark:border-[#138601]/15 flex flex-wrap gap-x-6 gap-y-1 text-[11px] text-gray-500 dark:text-green-200/60">
                {merged.registered_at && (
                  <span>Registered: <strong className="text-gray-700 dark:text-green-100/80">{formatDate(merged.registered_at)}</strong></span>
                )}
                {merged.created_at && (
                  <span>Created: <strong className="text-gray-700 dark:text-green-100/80">{formatDate(merged.created_at)}</strong></span>
                )}
                {merged.updated_at && (
                  <span>Last Updated: <strong className="text-gray-700 dark:text-green-100/80">{formatDate(merged.updated_at)}</strong></span>
                )}
              </div>
            )}
          </div>

          {/* Footer */}
          <div className="px-6 py-3.5 border-t border-gray-100 dark:border-[#138601]/25 bg-gray-50/50 dark:bg-[#041801]/50 flex items-center justify-end gap-2 shrink-0">
            {onEdit && merged.hasLiveProfile && (
              <button
                type="button"
                onClick={() => onEdit(merged)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-[#138601] hover:bg-[#0f6b01] text-white transition-colors cursor-pointer"
              >
                <Edit className="w-3.5 h-3.5" />
                <span>Edit Profile</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg text-xs font-semibold bg-gray-200/80 hover:bg-gray-300/80 dark:bg-[#041801] dark:hover:bg-[#0c4503] text-gray-800 dark:text-white transition-colors cursor-pointer"
            >
              Close
            </button>
          </div>
        </>
      )}
    </ModalTransition>
  );
};

export default StudentProfileModal;
