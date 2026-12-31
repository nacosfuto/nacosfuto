import React, { useState, useEffect } from 'react';
import PortalAdminLayout from '../components/PortalAdminLayout';
import { 
  Settings, 
  Save, 
  Building2, 
  GraduationCap, 
  CreditCard, 
  CheckCircle2,
  Calendar,
  Clock,
  Users,
  Shield,
  Lock,
  ShieldAlert,
  UserCheck,
  UserPlus,
  Plus,
  X,
  Check,
  Eye,
  ArrowRight,
  Sparkles,
  History,
  Trash2,
  AlertTriangle,
  Loader,
  KeyRound
} from 'lucide-react';
import { 
  getIdCardSettings, 
  getDuesSettings, 
  savePortalSettingsDirectly,
  fetchAcademicSessionsFromDatabase,
  setActiveAcademicSessionInDatabase,
  setActiveAcademicSemesterInDatabase,
  fetchAcademicSettingsFromDatabase,
  createAcademicSessionInDatabase
} from '@nacos/supabase';
import { 
  DEFAULT_ACADEMIC_YEAR_START,
  CURRENT_ACADEMIC_YEAR_START, 
  DEFAULT_ACADEMIC_SEMESTER,
  SUPPORTED_ACADEMIC_SEMESTERS,
  _getAcademicSession,
  getActiveAcademicSession,
  _getActiveAcademicYearStart,
  getActiveAcademicSemester,
  _setActiveAcademicSemester,
  parseSessionYears,
  previewProgression,
  onAcademicSessionChange,
  onAcademicSemesterChange
} from '@nacos/config/academic';
import { useTheme } from '../context/ThemeContext';
import { 
  fetchPortalAdminsFromSupabase, 
  updateAdminAssignedLevel, 
  getPortalAdminSession,
  createPortalAdmin,
  togglePortalAdminStatus,
  deletePortalAdmin,
  superAdminUpdateAdminPermissions,
  AVAILABLE_ADMIN_FEATURES
} from '@nacos/auth';

export const PortalAdminSettings = () => {
  const { theme } = useTheme();
  const isDark = theme === 'dark';

  const [idCardFee, setIdCardFee] = useState('');
  const [duesFee, setDuesFee] = useState('');
  const [academicSession, setAcademicSession] = useState('2026/2027');
  const [activeSemester, setActiveSemester] = useState(getActiveAcademicSemester);
  const [isSwitchingSemester, setIsSwitchingSemester] = useState(false);
  const [semesterActionMsg, setSemesterActionMsg] = useState('');
  const [allowRegistration, setAllowRegistration] = useState(true);
  const [savedSuccess, setSavedSuccess] = useState(false);
  const [saveError, setSaveError] = useState('');

  // Academic Sessions Management & Progression Preview
  const [sessionsList, setSessionsList] = useState([]);
  const [previewTargetSession, setPreviewTargetSession] = useState('2026/2027');
  const [isPreviewModalOpen, setIsPreviewModalOpen] = useState(false);
  const [isAddSessionModalOpen, setIsAddSessionModalOpen] = useState(false);
  const [isAddingSession, setIsAddingSession] = useState(false);
  const [sessionActionMsg, setSessionActionMsg] = useState('');
  const [newSessionData, setNewSessionData] = useState({
    sessionName: '2027/2028',
    makeCurrent: false
  });

  // Admin Scope Management
  const [currentAdmin, setCurrentAdmin] = useState(null);
  const [portalAdmins, setPortalAdmins] = useState([]);
  const [adminUpdateMsg, setAdminUpdateMsg] = useState('');
  const [isAddAdminModalOpen, setIsAddAdminModalOpen] = useState(false);
  const [isAddingAdmin, setIsAddingAdmin] = useState(false);
  const [addAdminError, setAddAdminError] = useState('');
  const [newAdminData, setNewAdminData] = useState({
    fullName: '',
    email: '',
    role: 'course_adviser',
    assignedLevel: '100',
    password: ''
  });
  const [deleteAdminModal, setDeleteAdminModal] = useState({ isOpen: false, admin: null, isDeleting: false });
  const [editAdminModal, setEditAdminModal] = useState({
    isOpen: false,
    admin: null,
    role: '',
    scope: '',
    assignedLevel: 'all',
    permissions: [],
    isSaving: false
  });

  useEffect(() => {
    // 1. Authoritative fetch directly from Supabase database
    getIdCardSettings().then(s => {
      if (s?.id_card_fee) setIdCardFee(s.id_card_fee);
      if (s?.academic_session) {
        setAcademicSession(s.academic_session);
        setPreviewTargetSession(s.academic_session);
      }
      if (s?.academic_semester) {
        setActiveSemester(s.academic_semester);
      }
      if (s?.is_application_open !== undefined) setAllowRegistration(Boolean(s.is_application_open));
    }).catch(e => console.warn('Supabase ID settings load warning:', e));

    getDuesSettings().then(ds => {
      if (ds?.dues_amount) setDuesFee(ds.dues_amount);
    }).catch(e => console.warn('Supabase Dues settings load warning:', e));

    fetchAcademicSessionsFromDatabase().then(sessions => {
      setSessionsList(Array.isArray(sessions) ? sessions : []);
      const cur = sessions.find(s => s.is_current === true);
      if (cur) {
        setAcademicSession(cur.session_name);
        setPreviewTargetSession(cur.session_name);
      }
    });

    fetchAcademicSettingsFromDatabase().then(settings => {
      if (settings?.activeSemester) {
        setActiveSemester(settings.activeSemester);
      }
      if (settings?.academicSession) {
        setAcademicSession(settings.academicSession);
        setPreviewTargetSession(settings.academicSession);
      }
    }).catch(e => console.warn('Supabase Academic settings load warning:', e));

    const unsubSession = onAcademicSessionChange(({ sessionName }) => {
      setAcademicSession(sessionName);
      setPreviewTargetSession(sessionName);
    });

    const unsubSemester = onAcademicSemesterChange((sem) => {
      if (sem) setActiveSemester(sem);
    });

    const handleIdFeeSync = (e) => {
      if (e?.detail?.id_card_fee != null && !isNaN(Number(e.detail.id_card_fee))) {
        setIdCardFee(Number(e.detail.id_card_fee));
      }
      if (e?.detail?.is_application_open !== undefined) {
        setAllowRegistration(Boolean(e.detail.is_application_open));
      }
    };

    const handleDuesFeeSync = (e) => {
      const amt = e?.detail?.dues_amount ?? e?.detail?.id_card_fee;
      if (amt != null && !isNaN(Number(amt))) {
        setDuesFee(Number(amt));
      }
    };

    window.addEventListener('nacos_id_card_settings_updated', handleIdFeeSync);
    window.addEventListener('nacos_dues_settings_updated', handleDuesFeeSync);

    const session = getPortalAdminSession();
    setCurrentAdmin(session);

    fetchPortalAdminsFromSupabase().then(liveAdmins => {
      setPortalAdmins(Array.isArray(liveAdmins) ? liveAdmins : []);
    });

    return () => {
      window.removeEventListener('nacos_id_card_settings_updated', handleIdFeeSync);
      window.removeEventListener('nacos_dues_settings_updated', handleDuesFeeSync);
      if (unsubSession) unsubSession();
      if (unsubSemester) unsubSemester();
    };
  }, []);

  // Confirmation modal for high-impact session switch
  const [confirmSessionModal, setConfirmSessionModal] = useState({ isOpen: false, session: null, targetSession: null, targetName: '' });

  const requestSwitchSession = (sess) => {
    const sName = sess?.session_name || sess?.id || String(sess);
    setConfirmSessionModal({
      isOpen: true,
      session: sess,
      targetSession: sess,
      targetName: sName
    });
  };

  const confirmAndExecuteSwitchSession = async () => {
    const target = confirmSessionModal.session || confirmSessionModal.targetSession;
    if (target) {
      await handleSwitchSession(target);
    }
  };

  const handleSwitchSession = async (sess) => {
    try {
      setIsSaving(true);
      setConfirmSessionModal({ isOpen: false, session: null });
      const res = await setActiveAcademicSessionInDatabase(sess.session_name || sess.id);
      if (res?.success) {
        setAcademicSession(res.sessionName);
        setPreviewTargetSession(res.sessionName);
        const updated = await fetchAcademicSessionsFromDatabase();
        setSessionsList(updated);
        setSessionActionMsg(`Active academic session switched to ${res.sessionName}. Student cohorts dynamically updated!`);
        setTimeout(() => setSessionActionMsg(''), 4500);
      }
    } catch (e) {
      setSaveError(`Failed to switch session: ${e.message}`);
    } finally {
      setIsSaving(false);
    }
  };

  const handleSwitchSemester = async (targetSem) => {
    if (targetSem === activeSemester || isSwitchingSemester) return;
    try {
      setIsSwitchingSemester(true);
      setSaveError('');
      const res = await setActiveAcademicSemesterInDatabase(targetSem);
      if (res?.success) {
        setActiveSemester(res.semester);
        setSemesterActionMsg(`Active semester switched to ${res.semester}. Course eligibility synchronized across portal!`);
        setTimeout(() => setSemesterActionMsg(''), 4500);
      }
    } catch (err) {
      console.error('Failed to switch semester:', err);
      setSaveError(`Failed to update active semester: ${err.message}`);
    } finally {
      setIsSwitchingSemester(false);
    }
  };

  const handleCreateNewSession = async (e) => {
    e.preventDefault();
    setIsAddingSession(true);
    try {
      const res = await createAcademicSessionInDatabase({
        sessionName: newSessionData.sessionName,
        isCurrent: newSessionData.makeCurrent
      });
      if (res?.success) {
        const updated = await fetchAcademicSessionsFromDatabase();
        setSessionsList(updated);
        if (newSessionData.makeCurrent) {
          setAcademicSession(newSessionData.sessionName);
          setPreviewTargetSession(newSessionData.sessionName);
        }
        setIsAddSessionModalOpen(false);
        setSessionActionMsg(`Academic session ${newSessionData.sessionName} added successfully.`);
        setTimeout(() => setSessionActionMsg(''), 4500);
      }
    } catch (err) {
      alert(`Error creating academic session: ${err.message}`);
    } finally {
      setIsAddingSession(false);
    }
  };

  const handleLevelChange = async (adminId, newLevel) => {
    try {
      const res = await updateAdminAssignedLevel(adminId, newLevel);
      if (res?.error) {
        setAdminUpdateMsg(`Error: ${res.error}`);
      } else {
        setPortalAdmins(res.admins);
        setAdminUpdateMsg(`Academic level assigned: ${newLevel === 'all' ? 'Full Level Rights' : `${newLevel} Level Only`}`);
      }
      setTimeout(() => setAdminUpdateMsg(''), 3500);
    } catch (e) {
      console.error(e);
      setAdminUpdateMsg(`Failed to update level in database: ${e.message}`);
    }
  };

  const handleCreateAdmin = async (e) => {
    e.preventDefault();
    if (!newAdminData.password || newAdminData.password.trim().length < 6) {
      setAddAdminError('Please enter an initial password with at least 6 characters.');
      return;
    }
    setIsAddingAdmin(true);
    setAddAdminError('');
    try {
      const cleanPassword = newAdminData.password.trim();
      const res = await createPortalAdmin({
        fullName: newAdminData.fullName,
        email: newAdminData.email,
        role: newAdminData.role,
        assignedLevel: newAdminData.assignedLevel,
        initialPassword: cleanPassword,
        password: cleanPassword
      });

      if (res?.error) {
        setAddAdminError(res.error);
      } else {
        setPortalAdmins(res.admins);
        setAdminUpdateMsg(`Administrator ${newAdminData.fullName} created & synced to database!`);
        setIsAddAdminModalOpen(false);
        setNewAdminData({
          fullName: '',
          email: '',
          role: 'course_adviser',
          assignedLevel: '100',
          password: ''
        });
        setTimeout(() => setAdminUpdateMsg(''), 4000);
      }
    } catch (err) {
      setAddAdminError(err.message || 'Failed to create administrator.');
    } finally {
      setIsAddingAdmin(false);
    }
  };

  const handleToggleAdminStatus = async (adminId, currentActive) => {
    try {
      const res = await togglePortalAdminStatus(adminId, !currentActive);
      if (res?.admins) {
        setPortalAdmins(res.admins);
        setAdminUpdateMsg(`Admin account status updated.`);
        setTimeout(() => setAdminUpdateMsg(''), 3000);
      }
    } catch (e) {
      setAdminUpdateMsg(`Status update error: ${e.message}`);
    }
  };

  const executeDeleteAdmin = async () => {
    if (!deleteAdminModal.admin) return;
    setDeleteAdminModal(prev => ({ ...prev, isDeleting: true }));
    try {
      const res = await deletePortalAdmin(deleteAdminModal.admin.id);
      if (res?.error) {
        setAdminUpdateMsg(`Error: ${res.error}`);
      } else {
        setPortalAdmins(res.admins || []);
        setAdminUpdateMsg(`Administrator ${deleteAdminModal.admin.full_name} permanently deleted.`);
      }
    } catch (e) {
      setAdminUpdateMsg(`Deletion error: ${e.message}`);
    } finally {
      setDeleteAdminModal({ isOpen: false, admin: null, isDeleting: false });
      setTimeout(() => setAdminUpdateMsg(''), 4000);
    }
  };

  const openEditAdminModal = (admin) => {
    setEditAdminModal({
      isOpen: true,
      admin,
      role: admin.role || 'portal_admin',
      scope: admin.scope || 'student_portal',
      assignedLevel: admin.assigned_level || admin.assignedLevel || 'all',
      permissions: Array.isArray(admin.permissions) ? [...admin.permissions] : [],
      isSaving: false
    });
  };

  const handleToggleEditPermission = (permKey) => {
    setEditAdminModal(prev => {
      const perms = Array.isArray(prev.permissions) ? prev.permissions : [];
      const exists = perms.includes(permKey);
      return {
        ...prev,
        permissions: exists ? perms.filter(p => p !== permKey) : [...perms, permKey]
      };
    });
  };

  const handleSelectAllPortalPermissions = () => {
    const portalKeys = (AVAILABLE_ADMIN_FEATURES || [])
      .filter(f => f.platform === 'portal' || f.platform === 'shared')
      .map(f => f.key);
    setEditAdminModal(prev => ({
      ...prev,
      permissions: Array.from(new Set([...(prev.permissions || []), ...portalKeys, 'student_portal.view', 'student_portal.students', 'student_portal.results']))
    }));
  };

  const handleClearAllEditPermissions = () => {
    setEditAdminModal(prev => ({
      ...prev,
      permissions: []
    }));
  };

  const handleSaveAdminPermissions = async (e) => {
    if (e && e.preventDefault) e.preventDefault();
    if (!editAdminModal.admin) return;
    setEditAdminModal(prev => ({ ...prev, isSaving: true }));

    try {
      const res = await superAdminUpdateAdminPermissions({
        adminId: editAdminModal.admin.id,
        permissions: Array.isArray(editAdminModal.permissions) ? editAdminModal.permissions : [],
        scope: editAdminModal.scope,
        role: editAdminModal.role,
        assignedLevel: editAdminModal.assignedLevel || 'all'
      });

      if (res?.error) {
        setAdminUpdateMsg(`Error: ${res.error}`);
        setEditAdminModal(prev => ({ ...prev, isSaving: false }));
      } else {
        setAdminUpdateMsg(`Permissions and scopes updated for ${editAdminModal.admin.full_name || editAdminModal.admin.email}!`);
        setEditAdminModal({ isOpen: false, admin: null, role: '', scope: '', assignedLevel: 'all', permissions: [], isSaving: false });
        const refreshed = await fetchPortalAdminsFromSupabase();
        setPortalAdmins(refreshed);
      }
      setTimeout(() => setAdminUpdateMsg(''), 4000);
    } catch (err) {
      setAdminUpdateMsg(`Failed to update permissions: ${err.message}`);
      setEditAdminModal(prev => ({ ...prev, isSaving: false }));
    }
  };

  const [isSaving, setIsSaving] = useState(false);

  const handleSave = async (e) => {
    e.preventDefault();
    setIsSaving(true);
    setSavedSuccess(false);
    setSaveError('');
    try {
      const parsedIdCard = Number(idCardFee);
      const parsedDues = Number(duesFee);

      if (isNaN(parsedIdCard) || parsedIdCard < 0) {
        throw new Error('Please enter a valid positive ID Card fee.');
      }
      if (isNaN(parsedDues) || parsedDues < 0) {
        throw new Error('Please enter a valid positive Departmental Dues fee.');
      }

      if (academicSession) {
        await setActiveAcademicSessionInDatabase(academicSession);
      }

      if (activeSemester) {
        await setActiveAcademicSemesterInDatabase(activeSemester);
      }

      // Single fast atomic database write directly to Supabase
      const res = await savePortalSettingsDirectly({
        idCardFee: parsedIdCard,
        duesFee: parsedDues,
        academicSession: academicSession || getActiveAcademicSession(),
        activeSemester: activeSemester || getActiveAcademicSemester(),
        allowRegistration
      });

      if (res?.error) {
        setSaveError(res.error);
      } else {
        setSavedSuccess(true);
        setTimeout(() => setSavedSuccess(false), 3500);
      }
    } catch (err) {
      console.error('Failed to save settings to database:', err);
      setSaveError(err.message || 'Failed to update settings in Supabase database.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <PortalAdminLayout 
      title="Student Portal Configuration & Academic Parameters"
      subtitle="Manage department structures, academic calendars, fee schedules, and registration gating"
    >
      <div className="max-w-4xl space-y-6">
        {savedSuccess && (
          <div className="p-4 rounded-xl bg-emerald-950/40 border border-emerald-800/60 flex items-center gap-3 text-emerald-300 text-xs">
            <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
            <span>Portal settings written directly to database and live across all devices.</span>
          </div>
        )}

        {saveError && (
          <div className="p-4 rounded-xl bg-rose-950/40 border border-rose-800/60 flex items-center gap-3 text-rose-300 text-xs">
            <ShieldAlert className="w-5 h-5 text-rose-400 shrink-0" />
            <span>Database Error: {saveError}</span>
          </div>
        )}

        <form onSubmit={handleSave} className="space-y-6">
          {/* Academic Session Card */}
          <div className="p-5 sm:p-6 rounded-2xl border bg-white dark:bg-[#083002] border-gray-200 dark:border-[#138601]/30 shadow-xs space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-sm sm:text-base font-extrabold flex items-center gap-2 text-gray-900 dark:text-white">
                  <span className="w-8 h-8 rounded-lg bg-[#138601]/10 dark:bg-[#138601]/25 text-[#138601] dark:text-[#4bd043] flex items-center justify-center shrink-0">
                    <Calendar className="w-4 h-4" />
                  </span>
                  <span>Academic Sessions &amp; Dynamic Progression</span>
                </h2>
                <p className="text-xs text-gray-500 dark:text-green-200/75 mt-1">
                  Switching the active academic session automatically recalculates levels across all student cohorts.
                </p>
              </div>

              <div className="flex items-center gap-2 shrink-0 flex-wrap">
                <button
                  type="button"
                  onClick={() => {
                    setPreviewTargetSession(academicSession || getActiveAcademicSession());
                    setIsPreviewModalOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold text-gray-700 dark:text-green-100 bg-gray-100 dark:bg-[#041801] border border-gray-200 dark:border-[#138601]/30 hover:bg-gray-200/70 dark:hover:bg-[#138601]/20 transition-colors cursor-pointer"
                >
                  <Eye className="w-3.5 h-3.5 text-[#138601] dark:text-[#4bd043]" />
                  <span>Preview Progression</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsAddSessionModalOpen(true)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold text-white bg-[#138601] hover:bg-[#0f6c01] shadow-xs transition-colors cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Session</span>
                </button>
              </div>
            </div>

            {sessionActionMsg && (
              <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800/60 flex items-center gap-2 text-emerald-800 dark:text-emerald-300 text-xs font-semibold">
                <CheckCircle2 className="w-4 h-4 text-[#138601] dark:text-[#4bd043] shrink-0" />
                <span>{sessionActionMsg}</span>
              </div>
            )}

            {semesterActionMsg && (
              <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800/60 flex items-center gap-2 text-emerald-800 dark:text-emerald-300 text-xs font-semibold">
                <CheckCircle2 className="w-4 h-4 text-[#138601] dark:text-[#4bd043] shrink-0" />
                <span>{semesterActionMsg}</span>
              </div>
            )}

            {/* Current Active Session & Semester Global Spotlight */}
            <div className="p-4 sm:p-5 rounded-2xl bg-gray-50/90 dark:bg-[#041801]/80 border border-gray-200 dark:border-[#138601]/30 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-gray-200/80 dark:border-[#138601]/20">
                <div className="space-y-0.5">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#138601] dark:text-[#4bd043]">
                    Portal Global Academic Context
                  </span>
                  <p className="text-xs text-gray-500 dark:text-green-200/75">
                    Active academic parameters synchronized in real time with the Student Portal and Registered Courses.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setPreviewTargetSession(academicSession || getActiveAcademicSession());
                    setIsPreviewModalOpen(true);
                  }}
                  className="text-xs font-semibold text-[#138601] dark:text-[#4bd043] hover:underline inline-flex items-center gap-1 cursor-pointer shrink-0 self-start sm:self-auto"
                >
                  <span>Inspect cohort progression</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Active Session Display */}
                <div className="p-4 rounded-xl bg-white dark:bg-[#083002] border border-gray-200 dark:border-[#138601]/30 shadow-2xs flex flex-col justify-between space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-gray-500 dark:text-green-200/70">
                      Active Academic Session
                    </span>
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-emerald-100 dark:bg-[#138601]/30 text-emerald-800 dark:text-[#4bd043] border border-emerald-200 dark:border-[#138601]/40">
                      <span className="w-1.5 h-1.5 rounded-full bg-[#138601] dark:bg-[#4bd043]" />
                      Active
                    </span>
                  </div>
                  <div className="text-2xl font-mono font-black text-gray-900 dark:text-white tracking-tight">
                    {academicSession || getActiveAcademicSession()}
                  </div>
                  <p className="text-[11px] text-gray-500 dark:text-green-200/70">
                    Progression rule:{' '}
                    <code className="px-1.5 py-0.5 rounded bg-gray-100 dark:bg-[#041801] text-gray-800 dark:text-[#4bd043] font-mono font-semibold">
                      Level = {parseSessionYears(academicSession).startYear} - EntryYear + 1
                    </code>
                  </p>
                </div>

                {/* Active Semester Selector */}
                <div className="p-4 rounded-xl bg-white dark:bg-[#083002] border border-gray-200 dark:border-[#138601]/30 shadow-2xs flex flex-col justify-between space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-gray-500 dark:text-green-200/70">
                      Active Semester
                    </span>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-emerald-100 dark:bg-[#138601]/30 text-emerald-800 dark:text-[#4bd043] border border-emerald-200 dark:border-[#138601]/40">
                      {isSwitchingSemester ? 'Saving...' : 'Synchronized'}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {['First Semester', 'Second Semester'].map((sem) => {
                      const isSelected = activeSemester === sem;
                      return (
                        <button
                          key={sem}
                          type="button"
                          onClick={() => handleSwitchSemester(sem)}
                          disabled={isSwitchingSemester}
                          className={`flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl text-xs font-bold transition-all cursor-pointer border ${
                            isSelected
                              ? 'bg-[#138601] hover:bg-[#0f6c01] text-white border-[#138601] shadow-xs'
                              : 'bg-gray-50 hover:bg-gray-100 text-gray-700 border-gray-200 dark:bg-[#041801] dark:hover:bg-[#138601]/20 dark:text-green-100 dark:border-[#138601]/30'
                          } ${isSwitchingSemester ? 'opacity-60 cursor-not-allowed' : ''}`}
                        >
                          {isSelected ? (
                            <CheckCircle2 className="w-3.5 h-3.5 text-white shrink-0" />
                          ) : (
                            <Clock className="w-3.5 h-3.5 text-gray-400 dark:text-green-200/60 shrink-0" />
                          )}
                          <span>{sem}</span>
                        </button>
                      );
                    })}
                  </div>
                  <p className="text-[11px] text-gray-500 dark:text-green-200/70">
                    Controls the active semester across the Student Portal without altering historical records.
                  </p>
                </div>
              </div>
            </div>

            {/* Institutional Academic Sessions Table */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <label className="block text-xs font-bold text-gray-700 dark:text-green-200 uppercase tracking-wider">
                  Institutional Academic Sessions Roster
                </label>
                <span className="text-[11px] font-medium text-gray-500 dark:text-green-200/70">
                  {sessionsList.length} {sessionsList.length === 1 ? 'session' : 'sessions'} configured
                </span>
              </div>
              <div className="divide-y divide-gray-100 dark:divide-[#138601]/20 border border-gray-200 dark:border-[#138601]/30 rounded-xl overflow-hidden text-xs bg-white dark:bg-[#041801]/50">
                {sessionsList.map((sess) => {
                  const isCurrent = sess.session_name === (academicSession || getActiveAcademicSession());
                  return (
                    <div
                      key={sess.id || sess.session_name}
                      className={`p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors ${
                        isCurrent
                          ? 'bg-emerald-50/60 dark:bg-[#138601]/15'
                          : 'hover:bg-gray-50 dark:hover:bg-[#083002]/60'
                      }`}
                    >
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-2">
                          <span className="font-extrabold text-gray-900 dark:text-white font-mono text-sm">
                            {sess.session_name}
                          </span>
                          {isCurrent && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-emerald-100 dark:bg-[#138601]/30 text-emerald-800 dark:text-[#4bd043] border border-emerald-200 dark:border-[#138601]/40">
                              <CheckCircle2 className="w-3 h-3" />
                              Current Active
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-gray-500 dark:text-green-200/70 font-mono">
                          Academic Inception Year: {sess.start_year || parseSessionYears(sess.session_name).startYear}
                        </p>
                      </div>

                      <div className="flex items-center gap-2 flex-wrap">
                        <button
                          type="button"
                          onClick={() => {
                            setPreviewTargetSession(sess.session_name);
                            setIsPreviewModalOpen(true);
                          }}
                          className="px-3 py-1.5 rounded-lg text-xs font-semibold border border-gray-200 dark:border-[#138601]/30 bg-white dark:bg-[#083002] text-gray-700 dark:text-green-100 hover:bg-gray-100 dark:hover:bg-[#138601]/20 transition-colors cursor-pointer"
                        >
                          Preview Impact
                        </button>
                        {!isCurrent && (
                          <button
                            type="button"
                            onClick={() => requestSwitchSession(sess)}
                            className="px-3 py-1.5 rounded-lg text-xs font-bold bg-[#138601] hover:bg-[#0f6c01] text-white shadow-2xs transition-colors cursor-pointer"
                          >
                            Set As Active Session
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Department & Faculty Structure Card */}
          <div className={`p-6 rounded-2xl border ${
            isDark ? 'bg-[#04160d] border-emerald-950/60' : 'bg-white border-slate-200'
          }`}>
            <h2 className="text-sm font-bold flex items-center gap-2 mb-4 text-emerald-400">
              <Building2 className="w-4 h-4" />
              <span>Departmental Scope & Faculties</span>
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1.5">
                  Designated Department
                </label>
                <input
                  type="text"
                  disabled
                  value="Computer Science"
                  className={`w-full rounded-xl px-3.5 py-2.5 text-xs border opacity-75 cursor-not-allowed ${
                    isDark ? 'bg-black/40 border-white/5 text-slate-400' : 'bg-slate-100 border-slate-200 text-slate-500'
                  }`}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1.5">
                  Parent School / Faculty
                </label>
                <input
                  type="text"
                  disabled
                  value="School of Information & Comm. Tech (SICT)"
                  className={`w-full rounded-xl px-3.5 py-2.5 text-xs border opacity-75 cursor-not-allowed ${
                    isDark ? 'bg-black/40 border-white/5 text-slate-400' : 'bg-slate-100 border-slate-200 text-slate-500'
                  }`}
                />
              </div>
            </div>
          </div>

          {/* Fees & ID Card Schedule Card */}
          <div className={`p-6 rounded-2xl border ${
            isDark ? 'bg-[#04160d] border-emerald-950/60' : 'bg-white border-slate-200'
          }`}>
            <h2 className="text-sm font-bold flex items-center gap-2 mb-4 text-emerald-400">
              <CreditCard className="w-4 h-4" />
              <span>Dues & ID Card Rates</span>
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1.5">
                  Student ID Card Fee (₦)
                </label>
                <input
                  type="number"
                  value={idCardFee}
                  onChange={(e) => setIdCardFee(e.target.value)}
                  className={`w-full rounded-xl px-3.5 py-2.5 text-xs border focus:outline-none transition-colors ${
                    isDark 
                      ? 'bg-black/30 border-white/10 text-white focus:border-emerald-500/60' 
                      : 'bg-slate-50 border-slate-300 text-slate-900 focus:border-emerald-500'
                  }`}
                  placeholder="e.g. 5000"
                />
                <span className="text-[10px] text-slate-400 mt-1 block">Live Bachs ID Card fee charged to students</span>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1.5">
                  Departmental Dues Fee (₦)
                </label>
                <input
                  type="number"
                  value={duesFee}
                  onChange={(e) => setDuesFee(e.target.value)}
                  className={`w-full rounded-xl px-3.5 py-2.5 text-xs border focus:outline-none transition-colors ${
                    isDark 
                      ? 'bg-black/30 border-white/10 text-white focus:border-emerald-500/60' 
                      : 'bg-slate-50 border-slate-300 text-slate-900 focus:border-emerald-500'
                  }`}
                  placeholder="e.g. 2500"
                />
                <span className="text-[10px] text-slate-400 mt-1 block">Live Bachs Dues clearance fee charged to students</span>
              </div>

              <div className="sm:col-span-2 pt-2">
                <label className="flex items-center gap-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={allowRegistration}
                    onChange={(e) => setAllowRegistration(e.target.checked)}
                    className="w-4 h-4 text-emerald-600 rounded focus:ring-emerald-500 border-slate-300"
                  />
                  <span className="text-xs font-semibold">Enable Student Portal Self-Registration</span>
                </label>
              </div>

              {/* Bachs Live Gateway Banner */}
              <div className="sm:col-span-2 mt-2 p-3.5 rounded-xl bg-emerald-950/30 border border-emerald-800/40 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs">
                <div className="flex items-center gap-2.5 text-emerald-300">
                  <div className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse" />
                  <span className="font-bold">Bachs Universal Payment Gateway Active (Live Production)</span>
                </div>
                <div className="text-[11px] text-emerald-400/80 font-mono">
                  All channels: ID Card, Dues, Events &amp; Custom Fees
                </div>
              </div>
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={isSaving}
              className="flex items-center gap-2 py-2.5 px-6 rounded-xl text-xs font-bold text-white bg-gradient-to-r from-emerald-700 to-emerald-600 hover:from-emerald-600 hover:to-emerald-500 transition-all shadow-md cursor-pointer disabled:opacity-50"
            >
              {isSaving ? <Loader className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              <span>{isSaving ? 'Syncing to Live Database...' : 'Save Portal Settings'}</span>
            </button>
          </div>
        </form>

        {/* ─── Administrator Academic Level Scoping Card ─── */}
        <div className={`p-6 rounded-2xl border space-y-4 ${
          isDark ? 'bg-[#04160d] border-emerald-950/60' : 'bg-white border-slate-200'
        }`}>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-emerald-400">
              <Users className="w-4 h-4" />
              <h2 className="text-sm font-bold">Administrator Level Assignments & Scope Rights</h2>
            </div>
            <div className="flex items-center gap-2.5">
              {adminUpdateMsg && (
                <span className="text-[11px] font-bold text-emerald-400 bg-emerald-950/60 px-3 py-1 rounded-md border border-emerald-800">
                  {adminUpdateMsg}
                </span>
              )}
              <button
                type="button"
                onClick={() => setIsAddAdminModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold text-white bg-gradient-to-r from-emerald-700 to-emerald-600 hover:from-emerald-600 hover:to-emerald-500 shadow-sm cursor-pointer transition-colors"
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>Add Administrator</span>
              </button>
            </div>
          </div>

          <p className="text-xs text-slate-400 leading-relaxed">
            Assign designated academic levels and specific operational features (e.g. <em>Results Management</em>, <em>Student Registry</em>, or <em>ID Processing</em>) to individual administrators. Course Advisers solely manage their assigned cohort results and student records.
          </p>

          <div className="divide-y divide-gray-100 dark:divide-white/10 border border-gray-200 dark:border-white/10 rounded-xl overflow-hidden text-xs">
            {portalAdmins.map((admin) => {
              const isSuper = admin.scope === 'super_admin' || admin.role === 'super_admin';
              const assigned = admin.assigned_level || 'all';
              const features = admin.permissions?.filter(p => p.startsWith('feature:')) || [
                'feature:student_registry',
                'feature:results_management'
              ];

              return (
                <div key={admin.id || admin.email} className="p-4 flex flex-col gap-3 hover:bg-black/5 dark:hover:bg-white/5 transition-colors">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-gray-900 dark:text-white">{admin.full_name}</span>
                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                          isSuper 
                            ? 'bg-purple-100 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300' 
                            : 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                        }`}>
                          {admin.role?.replace('_', ' ')}
                        </span>
                      </div>
                      <p className="text-[11px] text-gray-500 font-mono">{admin.email}</p>
                    </div>

                    <div className="flex items-center gap-2.5">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[11px] font-semibold text-gray-400">Level:</span>
                        <select
                          value={assigned}
                          onChange={(e) => handleLevelChange(admin.id, e.target.value)}
                          className={`px-2.5 py-1 rounded-lg text-xs font-bold border transition-colors ${
                            assigned === 'all'
                              ? 'bg-emerald-50 dark:bg-[#041801] text-[#138601] dark:text-[#4bd043] border-[#138601]/30'
                              : 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border-amber-300 dark:border-amber-800'
                          }`}
                        >
                          <option value="all">Full Access (All Levels)</option>
                          <option value="100">100 Level (Course Adviser)</option>
                          <option value="200">200 Level (Course Adviser)</option>
                          <option value="300">300 Level (Course Adviser)</option>
                          <option value="400">400 Level (Course Adviser)</option>
                          <option value="500">500 Level (Course Adviser)</option>
                        </select>
                      </div>

                      <button
                        type="button"
                        onClick={() => openEditAdminModal(admin)}
                        className="px-2.5 py-1 rounded-lg text-[11px] font-semibold border border-purple-300 dark:border-purple-800 bg-purple-50 dark:bg-purple-950/40 text-purple-700 dark:text-purple-300 hover:bg-purple-100 dark:hover:bg-purple-900/60 transition-colors cursor-pointer flex items-center gap-1"
                        title="Edit Role, Scope, Level & Capabilities"
                      >
                        <KeyRound className="w-3 h-3" />
                        <span>Edit Scopes</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleToggleAdminStatus(admin.id, admin.is_active !== false)}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer ${
                          admin.is_active !== false
                            ? 'bg-emerald-100/60 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-300 dark:border-emerald-800'
                            : 'bg-rose-100/60 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border-rose-300 dark:border-rose-800'
                        }`}
                        title={admin.is_active !== false ? 'Click to disable access' : 'Click to enable access'}
                      >
                        {admin.is_active !== false ? 'Active' : 'Disabled'}
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          if (currentAdmin && (currentAdmin.id === admin.id || currentAdmin.email === admin.email)) {
                            setAdminUpdateMsg('Security Safeguard: You cannot delete your own active account.');
                            setTimeout(() => setAdminUpdateMsg(''), 3500);
                            return;
                          }
                          setDeleteAdminModal({ isOpen: true, admin, isDeleting: false });
                        }}
                        disabled={currentAdmin && (currentAdmin.id === admin.id || currentAdmin.email === admin.email)}
                        className="p-1 rounded text-red-500 hover:text-red-700 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
                        title="Delete Administrator Permanently"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Feature-Based Capabilities Strip */}
                  <div className="pt-2 border-t border-gray-100 dark:border-white/5 flex flex-wrap items-center gap-2">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400">Assigned Features:</span>
                    {[
                      { key: 'feature:student_registry', label: 'Student Registry' },
                      { key: 'feature:results_management', label: 'Results & Grading' },
                      { key: 'feature:id_management', label: 'ID Verification' },
                      { key: 'feature:resource_management', label: 'Resource Management' }
                    ].map(f => {
                      const isActive = isSuper || features.includes(f.key) || admin.role === 'course_adviser' && (f.key === 'feature:student_registry' || f.key === 'feature:results_management');
                      return (
                        <span 
                          key={f.key}
                          className={`px-2 py-0.5 rounded text-[10px] font-semibold border ${
                            isActive
                              ? 'bg-green-50 dark:bg-[#083002] text-[#138601] dark:text-[#4bd043] border-[#138601]/30'
                              : 'bg-gray-100 dark:bg-white/5 text-gray-400 border-transparent opacity-60'
                          }`}
                        >
                          {f.label}
                        </span>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Modal: Add New Portal Administrator */}
        {isAddAdminModalOpen && (
          <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="bg-white dark:bg-[#083002] border border-gray-200 dark:border-[#138601]/40 rounded-2xl w-full max-w-md shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150">
              <div className="p-5 border-b border-gray-100 dark:border-[#138601]/25 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <UserPlus className="w-4 h-4 text-[#138601] dark:text-[#4bd043]" />
                  <h3 className="text-base font-bold text-gray-900 dark:text-white">Add Portal Administrator</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setIsAddAdminModalOpen(false)}
                  className="text-gray-400 hover:text-gray-700 dark:hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleCreateAdmin} className="p-5 space-y-4 text-xs">
                {addAdminError && (
                  <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/60 text-rose-700 dark:text-rose-300">
                    {addAdminError}
                  </div>
                )}

                <div>
                  <label className="block font-semibold text-gray-700 dark:text-green-200 mb-1">
                    Full Name &amp; Title *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Dr. Jacinta Odirichukwu"
                    value={newAdminData.fullName}
                    onChange={(e) => setNewAdminData({ ...newAdminData, fullName: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-lg bg-white dark:bg-[#041801] border border-gray-200 dark:border-[#138601]/40 text-gray-900 dark:text-white"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-gray-700 dark:text-green-200 mb-1">
                    Official Email Address *
                  </label>
                  <input
                    type="email"
                    required
                    placeholder="e.g. jacinta.odirichukwu@futo.edu.ng"
                    value={newAdminData.email}
                    onChange={(e) => setNewAdminData({ ...newAdminData, email: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-lg bg-white dark:bg-[#041801] border border-gray-200 dark:border-[#138601]/40 text-gray-900 dark:text-white"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-gray-700 dark:text-green-200 mb-1">
                      Administrative Role
                    </label>
                    <select
                      value={newAdminData.role}
                      onChange={(e) => setNewAdminData({ ...newAdminData, role: e.target.value })}
                      className="w-full px-3 py-2 rounded-lg bg-white dark:bg-[#041801] border border-gray-200 dark:border-[#138601]/40 text-gray-900 dark:text-white"
                    >
                      <option value="course_adviser">Course Adviser</option>
                      <option value="portal_admin">Portal Administrator</option>
                      <option value="electoral_admin">Electra Electoral Administrator</option>
                      <option value="super_admin">Super Administrator</option>
                    </select>
                  </div>

                  <div>
                    <label className="block font-semibold text-gray-700 dark:text-green-200 mb-1">
                      Assigned Level
                    </label>
                    <select
                      value={newAdminData.assignedLevel}
                      onChange={(e) => setNewAdminData({ ...newAdminData, assignedLevel: e.target.value })}
                      className="w-full px-3 py-2 rounded-lg bg-white dark:bg-[#041801] border border-gray-200 dark:border-[#138601]/40 text-gray-900 dark:text-white"
                    >
                      <option value="all">Full Access (All Levels)</option>
                      <option value="100">100 Level</option>
                      <option value="200">200 Level</option>
                      <option value="300">300 Level</option>
                      <option value="400">400 Level</option>
                      <option value="500">500 Level</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block font-semibold text-gray-700 dark:text-green-200 mb-1">
                    Initial Password *
                  </label>
                  <input
                    type="text"
                    required
                    value={newAdminData.password}
                    onChange={(e) => setNewAdminData({ ...newAdminData, password: e.target.value })}
                    placeholder="Enter initial password (min. 6 characters)"
                    className="w-full px-3.5 py-2.5 rounded-lg bg-white dark:bg-[#041801] border border-gray-200 dark:border-[#138601]/40 text-gray-900 dark:text-white font-mono text-sm"
                  />
                  <span className="text-[10px] text-gray-400 mt-1 block">Set an initial password. The administrator can change or reset this password anytime via email verification.</span>
                </div>

                <div className="pt-2 flex items-center justify-end gap-2.5">
                  <button
                    type="button"
                    onClick={() => setIsAddAdminModalOpen(false)}
                    className="px-4 py-2 rounded-lg font-semibold text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-[#041801] border border-gray-200 dark:border-[#138601]/30 transition-colors cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isAddingAdmin}
                    className="px-5 py-2 rounded-lg font-bold text-white bg-gradient-to-r from-emerald-700 to-emerald-600 hover:from-emerald-600 hover:to-emerald-500 shadow-sm transition-colors cursor-pointer disabled:opacity-50"
                  >
                    {isAddingAdmin ? 'Syncing to Database...' : 'Create Administrator'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Modal: Progression Impact Preview */}
        {isPreviewModalOpen && (
          <div
            className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4"
            onClick={() => setIsPreviewModalOpen(false)}
          >
            <div
              className="bg-white dark:bg-[#083002] border border-gray-200 dark:border-[#138601]/40 rounded-2xl w-full max-w-2xl shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150 flex flex-col max-h-[90vh]"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Modal Header */}
              <div className="px-6 py-4 border-b border-gray-200 dark:border-[#138601]/25 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-[#138601]/10 dark:bg-[#138601]/25 text-[#138601] dark:text-[#4bd043] flex items-center justify-center shrink-0">
                    <Sparkles className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-gray-900 dark:text-white leading-tight">
                      Cohort Progression Matrix Preview
                    </h3>
                    <p className="text-xs text-gray-500 dark:text-green-200/70">
                      Inspect how student levels and graduation cohorts resolve for this session
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setIsPreviewModalOpen(false)}
                  className="p-1.5 rounded-lg text-gray-400 hover:text-gray-700 dark:hover:text-white hover:bg-gray-100 dark:hover:bg-[#041801] transition-colors cursor-pointer"
                  aria-label="Close preview"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Modal Body */}
              <div className="p-6 space-y-4 text-xs overflow-y-auto">
                {/* Session Selector in Modal */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-xl bg-gray-50 dark:bg-[#041801]/70 border border-gray-200 dark:border-[#138601]/30">
                  <div>
                    <span className="text-[10px] uppercase font-bold tracking-wider text-gray-500 dark:text-green-200/70 block">
                      Previewing Target Session
                    </span>
                    <div className="flex items-center gap-2 mt-0.5">
                      <span className="text-base font-mono font-extrabold text-gray-900 dark:text-white">
                        {previewTargetSession}
                      </span>
                      {previewTargetSession === academicSession && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-emerald-100 dark:bg-[#138601]/30 text-emerald-800 dark:text-[#4bd043]">
                          Active
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="text-gray-500 dark:text-green-200/70 font-medium">Inspect session:</span>
                    <select
                      value={previewTargetSession}
                      onChange={(e) => setPreviewTargetSession(e.target.value)}
                      className="px-3 py-1.5 rounded-lg border border-gray-300 dark:border-[#138601]/40 bg-white dark:bg-[#083002] text-gray-900 dark:text-white font-mono font-bold focus:outline-none focus:ring-1 focus:ring-[#138601] cursor-pointer"
                    >
                      {sessionsList.map(s => (
                        <option key={s.session_name} value={s.session_name}>
                          {s.session_name} {s.session_name === academicSession ? '(Current)' : ''}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Cohort Progression Table */}
                <div className="border border-gray-200 dark:border-[#138601]/30 rounded-xl overflow-hidden bg-white dark:bg-[#041801]/40">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left">
                      <thead className="bg-gray-50 dark:bg-[#041801]/80 border-b border-gray-200 dark:border-[#138601]/25 font-bold text-[10px] uppercase tracking-wider text-gray-500 dark:text-green-200/70">
                        <tr>
                          <th className="py-3 px-4">Cohort (Entry Year)</th>
                          <th className="py-3 px-4">Calculated Level</th>
                          <th className="py-3 px-4">Academic Status</th>
                          <th className="py-3 px-4">Graduation Class</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100 dark:divide-[#138601]/15 font-mono text-xs">
                        {previewProgression(parseSessionYears(previewTargetSession).startYear).map((row) => (
                          <tr key={row.cohort} className="hover:bg-gray-50/80 dark:hover:bg-[#062602]/60 transition-colors">
                            <td className="py-3 px-4 font-bold text-gray-900 dark:text-white whitespace-nowrap">
                              {row.cohort} Cohort <span className="text-gray-400 font-normal">({row.cohort}XXXX)</span>
                            </td>
                            <td className="py-3 px-4 whitespace-nowrap">
                              <span className={`inline-block px-2.5 py-0.5 rounded-md text-[11px] font-bold border ${
                                row.isGraduated
                                  ? 'bg-purple-50 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300 border-purple-200 dark:border-purple-800'
                                  : 'bg-emerald-50 dark:bg-[#138601]/25 text-emerald-800 dark:text-[#4bd043] border-emerald-200 dark:border-[#138601]/40'
                              }`}>
                                {row.levelString}
                              </span>
                            </td>
                            <td className="py-3 px-4 whitespace-nowrap font-sans">
                              <span className={row.isGraduated ? 'text-purple-700 dark:text-purple-300 font-semibold' : 'text-[#138601] dark:text-[#4bd043] font-semibold'}>
                                {row.status}
                              </span>
                            </td>
                            <td className="py-3 px-4 text-gray-600 dark:text-green-100/80 whitespace-nowrap font-sans font-medium">
                              {row.classOfDisplay}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/50 text-xs text-emerald-900 dark:text-emerald-200 leading-relaxed">
                  <strong>Scalable Progression Guarantee:</strong> Student levels are calculated dynamically using{' '}
                  <code className="px-1.5 py-0.5 rounded bg-white dark:bg-[#041801] border border-emerald-200 dark:border-emerald-800/50 font-mono text-[11px] font-semibold text-[#138601] dark:text-[#4bd043]">
                    CurrentYear - EntryYear + 1
                  </code>
                  . When students reach graduation, their portal accounts remain active as Alumni with their{' '}
                  <code className="px-1 py-0.5 rounded bg-white dark:bg-[#041801] font-mono text-[11px] font-semibold">Class of</code> preserved.
                </div>
              </div>

              {/* Modal Footer */}
              <div className="px-6 py-4 bg-gray-50/80 dark:bg-[#041801]/60 border-t border-gray-200 dark:border-[#138601]/25 flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => setIsPreviewModalOpen(false)}
                  className="px-4 py-2 rounded-lg text-xs font-semibold text-gray-700 dark:text-gray-300 bg-white dark:bg-[#083002] hover:bg-gray-100 dark:hover:bg-[#041801] border border-gray-200 dark:border-[#138601]/30 transition-colors cursor-pointer"
                >
                  Close Preview
                </button>

                {previewTargetSession !== academicSession && (
                  <button
                    type="button"
                    onClick={() => {
                      setIsPreviewModalOpen(false);
                      requestSwitchSession({ session_name: previewTargetSession });
                    }}
                    className="px-5 py-2 rounded-lg text-xs font-bold text-white bg-[#138601] hover:bg-[#0f6c01] shadow-xs transition-colors cursor-pointer"
                  >
                    Activate {previewTargetSession} Session
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Modal: Confirm Session Switch */}
        {confirmSessionModal.isOpen && (
          <div
            className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4"
            onClick={() => setConfirmSessionModal({ isOpen: false, targetSession: null, targetName: '' })}
          >
            <div
              className="bg-white dark:bg-[#083002] border border-gray-200 dark:border-[#138601]/40 rounded-2xl w-full max-w-md shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-6 py-4 border-b border-gray-200 dark:border-[#138601]/25 flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-lg bg-amber-100 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                    <ShieldAlert className="w-4 h-4" />
                  </div>
                  <h3 className="text-base font-bold text-gray-900 dark:text-white">Change Academic Session?</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setConfirmSessionModal({ isOpen: false, targetSession: null, targetName: '' })}
                  className="p-1.5 rounded-lg text-gray-400 hover:text-gray-700 dark:hover:text-white hover:bg-gray-100 dark:hover:bg-[#041801] transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-6 space-y-4 text-xs">
                <p className="text-gray-600 dark:text-gray-300 leading-relaxed">
                  Changing the active academic session will update the academic level displayed across the portal based on each student&apos;s entry year.
                </p>

                <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/50 flex items-center justify-between">
                  <span className="text-emerald-800 dark:text-emerald-300 font-semibold">Target Session:</span>
                  <span className="font-mono font-extrabold text-sm text-[#138601] dark:text-[#4bd043]">{confirmSessionModal.targetName}</span>
                </div>

                <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/50 text-[11px] text-amber-900 dark:text-amber-200 leading-relaxed">
                  <strong>Notice:</strong> Permanent student records (registration numbers, entry years, historical payments, and completed election logs) will remain safely intact and will not be mutated.
                </div>
              </div>

              <div className="px-6 py-4 bg-gray-50/80 dark:bg-[#041801]/60 border-t border-gray-200 dark:border-[#138601]/25 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setConfirmSessionModal({ isOpen: false, targetSession: null, targetName: '' })}
                  className="px-4 py-2 rounded-lg text-xs font-semibold text-gray-700 dark:text-gray-300 bg-white dark:bg-[#083002] hover:bg-gray-100 dark:hover:bg-[#041801] border border-gray-200 dark:border-[#138601]/30 transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={confirmAndExecuteSwitchSession}
                  className="px-5 py-2 rounded-lg text-xs font-bold text-white bg-[#138601] hover:bg-[#0f6c01] shadow-xs transition-colors cursor-pointer"
                >
                  Change Session
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Modal: Add New Academic Session */}
        {isAddSessionModalOpen && (
          <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="bg-white dark:bg-[#083002] border border-gray-200 dark:border-[#138601]/40 rounded-2xl w-full max-w-md shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150">
              <div className="p-5 border-b border-gray-100 dark:border-[#138601]/25 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-[#138601] dark:text-[#4bd043]" />
                  <h3 className="text-base font-bold text-gray-900 dark:text-white">Add Future Academic Session</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setIsAddSessionModalOpen(false)}
                  className="text-gray-400 hover:text-gray-700 dark:hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleCreateNewSession} className="p-5 space-y-4 text-xs">
                <div>
                  <label className="block font-semibold text-gray-700 dark:text-green-200 mb-1">
                    Academic Session Name * (Format: YYYY/YYYY)
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. 2027/2028"
                    value={newSessionData.sessionName}
                    onChange={(e) => setNewSessionData({ ...newSessionData, sessionName: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-lg bg-white dark:bg-[#041801] border border-gray-200 dark:border-[#138601]/40 text-gray-900 dark:text-white font-mono"
                  />
                  <span className="text-[10px] text-gray-400 mt-1 block">
                    Calculates entry year progression for {parseSessionYears(newSessionData.sessionName).startYear} inception.
                  </span>
                </div>

                <div className="pt-2">
                  <label className="flex items-center gap-2.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={newSessionData.makeCurrent}
                      onChange={(e) => setNewSessionData({ ...newSessionData, makeCurrent: e.target.checked })}
                      className="w-4 h-4 text-emerald-600 rounded focus:ring-emerald-500 border-slate-300"
                    />
                    <span className="font-semibold text-gray-700 dark:text-green-200">
                      Set as current active session immediately upon creation
                    </span>
                  </label>
                </div>

                <div className="pt-3 flex items-center justify-end gap-2.5">
                  <button
                    type="button"
                    onClick={() => setIsAddSessionModalOpen(false)}
                    className="px-4 py-2 rounded-lg font-semibold text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-[#041801] border border-gray-200 dark:border-[#138601]/30 transition-colors cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isAddingSession}
                    className="px-5 py-2 rounded-lg font-bold text-white bg-gradient-to-r from-emerald-700 to-emerald-600 hover:from-emerald-600 shadow-sm transition-colors cursor-pointer disabled:opacity-50 inline-flex items-center gap-1.5"
                  >
                    {isAddingSession ? <Loader className="w-3.5 h-3.5 animate-spin" /> : null}
                    <span>{isAddingSession ? 'Saving Session...' : 'Create Academic Session'}</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
        {/* Modal: Confirm Administrator Deletion */}
        {deleteAdminModal.isOpen && deleteAdminModal.admin && (
          <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="w-full max-w-md rounded-2xl bg-white dark:bg-[#083002] border border-red-300 dark:border-red-800/80 p-6 space-y-4 shadow-2xl animate-in fade-in zoom-in-95">
              <div className="flex items-center gap-3 text-red-600 dark:text-red-400">
                <div className="w-10 h-10 rounded-xl bg-red-100 dark:bg-red-950/80 flex items-center justify-center">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-gray-900 dark:text-white">Delete Administrator</h3>
                  <p className="text-xs text-red-600 dark:text-red-400">Database deletion is permanent and immediate.</p>
                </div>
              </div>

              <div className="p-3 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/50 rounded-xl text-xs space-y-2 text-gray-700 dark:text-red-200">
                <p>Are you sure you want to delete administrator rights for:</p>
                <div className="font-bold text-gray-900 dark:text-white">
                  {deleteAdminModal.admin.full_name} ({deleteAdminModal.admin.email})
                </div>
                <p className="text-[11px] text-red-700 dark:text-red-300">
                  This revokes access immediately across all devices and removes their record from the database.
                </p>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  disabled={deleteAdminModal.isDeleting}
                  onClick={() => setDeleteAdminModal({ isOpen: false, admin: null, isDeleting: false })}
                  className="px-4 py-2 rounded-lg text-gray-600 bg-gray-100 dark:bg-white/10 dark:text-gray-300 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={deleteAdminModal.isDeleting}
                  onClick={executeDeleteAdmin}
                  className="px-5 py-2 rounded-lg text-white bg-red-600 hover:bg-red-700 font-semibold cursor-pointer shadow-xs inline-flex items-center gap-1.5"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>{deleteAdminModal.isDeleting ? 'Deleting...' : 'Delete Permanently'}</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Modal: Edit Administrator Scopes, Roles & Permissions */}
        {editAdminModal.isOpen && editAdminModal.admin && (
          <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="w-full max-w-2xl rounded-2xl bg-white dark:bg-[#083002] border border-gray-200 dark:border-[#138601]/40 p-6 space-y-4 shadow-2xl animate-in fade-in zoom-in-95 max-h-[90vh] overflow-y-auto">
              <div className="flex items-center justify-between pb-3 border-b border-gray-200 dark:border-[#138601]/30">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-purple-100 dark:bg-purple-950/80 flex items-center justify-center text-purple-600 dark:text-purple-300">
                    <KeyRound className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-gray-900 dark:text-white">
                      Edit Administrator Capabilities &amp; Scopes
                    </h3>
                    <p className="text-xs text-gray-500 dark:text-gray-400">
                      Managing permissions for: <span className="font-semibold text-gray-800 dark:text-gray-200">{editAdminModal.admin.full_name}</span> ({editAdminModal.admin.email})
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setEditAdminModal({ isOpen: false, admin: null, role: '', scope: '', assignedLevel: 'all', permissions: [], isSaving: false })}
                  className="text-gray-400 hover:text-gray-700 dark:hover:text-white cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleSaveAdminPermissions} className="space-y-4 text-xs">
                {/* Role, Scope and Academic Level Configuration */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block font-semibold mb-1 text-gray-700 dark:text-green-200">
                      Administrative Role
                    </label>
                    <select
                      value={editAdminModal.role}
                      onChange={(e) => setEditAdminModal(prev => ({ ...prev, role: e.target.value }))}
                      className="w-full px-3 py-2 rounded-lg bg-gray-50 dark:bg-[#041801] border border-gray-200 dark:border-[#138601]/30 font-semibold text-gray-900 dark:text-white"
                    >
                      <option value="portal_admin">Portal Administrator</option>
                      <option value="course_adviser">Course Adviser (Results &amp; Registry)</option>
                      <option value="website_admin">Website Administrator</option>
                      <option value="electoral_admin">Electoral Commissioner (Electra)</option>
                      <option value="super_admin">Super Administrator (Universal)</option>
                    </select>
                  </div>

                  <div>
                    <label className="block font-semibold mb-1 text-gray-700 dark:text-green-200">
                      Platform Scope
                    </label>
                    <select
                      value={editAdminModal.scope}
                      onChange={(e) => setEditAdminModal(prev => ({ ...prev, scope: e.target.value }))}
                      className="w-full px-3 py-2 rounded-lg bg-gray-50 dark:bg-[#041801] border border-gray-200 dark:border-[#138601]/30 font-semibold text-gray-900 dark:text-white"
                    >
                      <option value="student_portal">Student Portal</option>
                      <option value="main_website">Main Website</option>
                      <option value="electoral_admin">Electra Electoral System</option>
                      <option value="super_admin">Universal All Platforms</option>
                    </select>
                  </div>

                  <div>
                    <label className="block font-semibold mb-1 text-gray-700 dark:text-green-200">
                      Assigned Level
                    </label>
                    <select
                      value={editAdminModal.assignedLevel || 'all'}
                      onChange={(e) => setEditAdminModal(prev => ({ ...prev, assignedLevel: e.target.value }))}
                      className="w-full px-3 py-2 rounded-lg bg-gray-50 dark:bg-[#041801] border border-gray-200 dark:border-[#138601]/30 font-semibold text-gray-900 dark:text-white"
                    >
                      <option value="all">Full Access (All Levels)</option>
                      <option value="100">100 Level</option>
                      <option value="200">200 Level</option>
                      <option value="300">300 Level</option>
                      <option value="400">400 Level</option>
                      <option value="500">500 Level</option>
                    </select>
                  </div>
                </div>

                {/* Granular Capabilities & Feature Checklist */}
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <label className="font-bold text-gray-700 dark:text-green-200">
                      Assigned Capabilities &amp; Features ({(editAdminModal.permissions || []).length} active)
                    </label>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={handleSelectAllPortalPermissions}
                        className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer"
                      >
                        Select All Portal
                      </button>
                      <span className="text-gray-300 dark:text-gray-600">&bull;</span>
                      <button
                        type="button"
                        onClick={handleClearAllEditPermissions}
                        className="text-[11px] font-semibold text-gray-500 hover:underline cursor-pointer"
                      >
                        Clear All
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 bg-gray-50 dark:bg-[#041801] p-3 rounded-xl border border-gray-200 dark:border-[#138601]/25 max-h-64 overflow-y-auto">
                    {(AVAILABLE_ADMIN_FEATURES || []).map(feat => {
                      const isChecked = (editAdminModal.permissions || []).includes(feat.key);

                      return (
                        <label key={feat.key} className="flex items-start gap-2 p-1.5 rounded hover:bg-white dark:hover:bg-white/5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={() => handleToggleEditPermission(feat.key)}
                            className="mt-0.5 w-3.5 h-3.5 text-emerald-600 rounded focus:ring-emerald-500"
                          />
                          <div>
                            <span className="font-semibold text-gray-900 dark:text-white block leading-tight">{feat.label}</span>
                            <span className="text-[10px] text-gray-400 block">{feat.description}</span>
                          </div>
                        </label>
                      );
                    })}
                  </div>
                </div>

                <div className="flex justify-end gap-2 pt-3 border-t border-gray-100 dark:border-[#138601]/20">
                  <button
                    type="button"
                    onClick={() => setEditAdminModal({ isOpen: false, admin: null, role: '', scope: '', assignedLevel: 'all', permissions: [], isSaving: false })}
                    disabled={editAdminModal.isSaving}
                    className="px-4 py-2 rounded-lg text-gray-600 bg-gray-100 dark:bg-white/10 dark:text-gray-300 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={editAdminModal.isSaving}
                    className="px-5 py-2 rounded-lg font-bold text-white bg-gradient-to-r from-emerald-700 to-emerald-600 hover:from-emerald-600 shadow-sm transition-colors cursor-pointer disabled:opacity-50 inline-flex items-center gap-1.5"
                  >
                    {editAdminModal.isSaving ? <Loader className="w-3.5 h-3.5 animate-spin" /> : <KeyRound className="w-3.5 h-3.5" />}
                    <span>{editAdminModal.isSaving ? 'Saving Permissions...' : 'Save Permissions to Database'}</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    </PortalAdminLayout>
  );
};

export default PortalAdminSettings;
