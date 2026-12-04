import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import PortalAdminLayout from '../components/PortalAdminLayout';
import { 
  Users, 
  Search, 
  UserPlus, 
  Upload, 
  Download, 
  RotateCcw, 
  CheckCircle, 
  BadgeCheck,
  XCircle, 
  KeyRound, 
  Edit, 
  Eye, 
  Filter, 
  GraduationCap, 
  RefreshCw, 
  Clock,
  Loader,
  CreditCard, 
  ShieldCheck, 
  FileSpreadsheet, 
  AlertTriangle, 
  Trash2, 
  Lock, 
  UserCheck, 
  Building2, 
  ShieldAlert, 
  Award, 
  Settings2, 
  HelpCircle 
} from 'lucide-react';
import {
  processStudentCsv,
  detectColumnMappings,
  generateSampleCsvTemplate,
  exportErrorReportCsv
} from '@nacos/supabase/studentCsvEngine';
import { 
  adminGetAllStudents, 
  adminAddStudent, 
  adminUpdateStudent, 
  adminToggleStudentStatus, 
  adminResetStudentPassword,
  adminGetAllVerifiedStudents,
  adminImportVerifiedStudents,
  adminResetVerifiedStudentRegistration,
  adminToggleVerifiedStudentStatus,
  adminAddVerifiedStudent,
  adminDeleteVerifiedStudent,
  adminDeleteStudent,
  adminRevokeStudentRegistration,
  submitAccountRecoveryRequest,
  getRecoveryRequests,
  reviewRecoveryRequest,
  adminRevokeStudentDues,
  adminRevokeStudentIdCard,
  adminResetStudentRegistration,
  adminMarkStudentGraduation,
  supabase
} from '@nacos/supabase';
import { 
  parseAdmissionYear, 
  calculateCurrentLevel, 
  calculateAcademicProgression,
  calculateExpectedGraduation, 
  CURRENT_ACADEMIC_YEAR_START,
  getAcademicSession,
  getActiveAcademicSession,
  getActiveAcademicYearStart,
  onAcademicSessionChange
} from '@nacos/config/academic';
import { getPortalAdminSession, canAccessLevel, getAccessibleLevels } from '@nacos/auth';

const AdminStudents = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialTab = searchParams.get('tab') === 'accounts' ? 'accounts' : 'roster';

  // Navigation tabs: 'roster' (Verified Whitelist) or 'accounts' (Active Registered Users)
  const [activeTab, setActiveTab] = useState(initialTab);

  useEffect(() => {
    const tabParam = searchParams.get('tab');
    if (tabParam === 'accounts' || tabParam === 'roster' || tabParam === 'recovery') {
      setActiveTab(tabParam);
    }
  }, [searchParams]);

  // Admin session & level scoping
  const [adminSession, setAdminSession] = useState(null);

  // Datasets
  const [verifiedRoster, setVerifiedRoster] = useState([]);
  const [activeAccounts, setActiveAccounts] = useState([]);

  // Search & Filters
  const [searchTerm, setSearchTerm] = useState('');
  const [departmentFilter, setDepartmentFilter] = useState('ALL');
  const [levelFilter, setLevelFilter] = useState('ALL');
  const [regStatusFilter, setRegStatusFilter] = useState('ALL'); // 'ALL', 'REGISTERED', 'PENDING'

  // Modals
  const [isAddRosterModalOpen, setIsAddRosterModalOpen] = useState(false);
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isResetPasswordModalOpen, setIsResetPasswordModalOpen] = useState(false);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [studentToDelete, setStudentToDelete] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isSavingRoster, setIsSavingRoster] = useState(false);
  const [isSavingEdit, setIsSavingEdit] = useState(false);
  const [selectedStudent, setSelectedStudent] = useState(null);

  // Live Synchronization State
  const [isLiveConnected, setIsLiveConnected] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [lastSynced, setLastSynced] = useState(null);

  // Notifications
  const [feedback, setFeedback] = useState({ message: '', type: '' });
  const [currentUser, setCurrentUser] = useState(null);

  // Add Verified Student Form State
  const [newRosterStudent, setNewRosterStudent] = useState({
    surname: '',
    firstName: '',
    middleName: '',
    fullName: '',
    matricNumber: '',
    level: '',
    email: '',
    phone: '',
    department: 'Computer Science',
    faculty: 'School of Information & Communication Tech (SICT)',
    programme: 'B.Tech Computer Science',
    programmeDuration: 5
  });

  // Bulk CSV Import State
  const fileInputRef = useRef(null);
  const [importFileName, setImportFileName] = useState('');
  const [rawCsvText, setRawCsvText] = useState('');
  const [parsedImportData, setParsedImportData] = useState([]);
  const [importValidation, setImportValidation] = useState(null);
  const [customColumnMappings, setCustomColumnMappings] = useState(null);
  const [importMode, setImportMode] = useState('add_only'); // 'add_only' | 'update'
  const [importActiveViewTab, setImportActiveViewTab] = useState('valid'); // 'valid' | 'duplicates' | 'errors'
  const [showMappingSettings, setShowMappingSettings] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [importProgressStatus, setImportProgressStatus] = useState('');

  // Edit / Password Reset States
  const [editStudentData, setEditStudentData] = useState({});
  const [newPasswordInput, setNewPasswordInput] = useState('');

  // Account Recovery Requests
  const [recoveryRequests, setRecoveryRequests] = useState([]);
  const [recoveryReviewNote, setRecoveryReviewNote] = useState('');
  const [selectedRecoveryRequest, setSelectedRecoveryRequest] = useState(null);

  useEffect(() => {
    loadData();
    const session = getPortalAdminSession();
    setAdminSession(session);
    if (session?.assigned_level && session.assigned_level !== 'all') {
      const clean = session.assigned_level.replace(/[^0-9]/g, '');
      setLevelFilter(clean);
    }

    const stored = localStorage.getItem('nacos_user');
    if (stored) {
      try {
        setCurrentUser(JSON.parse(stored));
      } catch (e) {
        console.error(e);
      }
    }

    // 1. Live Supabase Realtime Subscription: Instantly synchronize registry when database changes
    let channel = null;
    if (supabase) {
      channel = supabase
        .channel('admin-student-registry-live-sync')
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'profiles' },
          (payload) => {
            console.log('[Live Registry Sync] profiles changed:', payload.eventType);
            loadData(true);
          }
        )
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'verified_students' },
          (payload) => {
            console.log('[Live Registry Sync] verified_students changed:', payload.eventType);
            loadData(true);
          }
        )
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'account_recovery_requests' },
          (payload) => {
            console.log('[Live Registry Sync] recovery requests changed:', payload.eventType);
            loadData(true);
          }
        )
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'id_card_settings', filter: 'id=eq.store_verified_roster' },
          (payload) => {
            console.log('[Live Registry Sync] store_verified_roster changed:', payload.eventType);
            loadData(true);
          }
        )
        .subscribe((status) => {
          setIsLiveConnected(status === 'SUBSCRIBED');
        });
    }

    // 2. Passive Polling Heartbeat (relaxed 5-minute fallback)
    const pollingInterval = setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
        loadData(true);
      }
    }, 300000);

    // 3. Re-sync on window focus / tab visibility change (with debounce guard)
    let lastVisibilitySync = Date.now();
    const handleVisibility = () => {
      if (document.visibilityState === 'visible' && Date.now() - lastVisibilitySync > 30000) {
        lastVisibilitySync = Date.now();
        loadData(true);
      }
    };
    window.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('focus', handleVisibility);

    return () => {
      if (channel && supabase) {
        supabase.removeChannel(channel);
      }
      clearInterval(pollingInterval);
      window.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('focus', handleVisibility);
    };
  }, []);

  // Listen for academic session progression changes across the portal
  useEffect(() => {
    const unsub = onAcademicSessionChange(() => {
      loadData(true);
    });
    return unsub;
  }, []);

  const loadData = async (silent = false) => {
    if (!silent) setIsRefreshing(true);
    try {
      const roster = await adminGetAllVerifiedStudents();
      setVerifiedRoster(Array.isArray(roster) ? roster : []);

      const accounts = await adminGetAllStudents();
      setActiveAccounts(Array.isArray(accounts) ? accounts : []);

      const recovery = await getRecoveryRequests();
      setRecoveryRequests(Array.isArray(recovery) ? recovery : []);
      setLastSynced(new Date());
    } catch (err) {
      console.warn('[Registry Live Load Error]:', err);
    } finally {
      if (!silent) setIsRefreshing(false);
    }
  };

  const showNotification = (message, type = 'success') => {
    setFeedback({ message, type });
    setTimeout(() => setFeedback({ message: '', type: '' }), 4000);
  };

  // Real-time calculation for Add Modal
  const newStudentAcademic = useMemo(() => {
    if (!newRosterStudent.matricNumber || !newRosterStudent.matricNumber.trim()) return null;
    const duration = parseInt(newRosterStudent.programmeDuration, 10) || 5;
    const progression = calculateAcademicProgression({
      registration_number: newRosterStudent.matricNumber,
      admission_year: newRosterStudent.admissionYear,
      programme_duration: duration,
      level: newRosterStudent.level
    });
    return {
      valid: progression.valid,
      admissionYear: progression.admissionYear,
      levelString: newRosterStudent.level || progression.levelString,
      gradYear: progression.expectedGraduationYear
    };
  }, [newRosterStudent.matricNumber, newRosterStudent.admissionYear, newRosterStudent.level, newRosterStudent.programmeDuration]);

  // Filtered Roster
  const filteredRoster = useMemo(() => {
    return verifiedRoster.filter(s => {
      // Level authority guard
      if (adminSession && !canAccessLevel(adminSession, s.level)) {
        return false;
      }

      const matchSearch = 
        s.full_name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        s.registration_number?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        s.email?.toLowerCase().includes(searchTerm.toLowerCase());
      
      const matchDept = departmentFilter === 'ALL' || s.department === departmentFilter;
      const matchLevel = levelFilter === 'ALL' 
        ? true 
        : levelFilter === 'GRADUATED'
          ? Boolean(s.is_graduated || String(s.level || '').toLowerCase().startsWith('graduated') || String(s.status || '').toLowerCase() === 'graduated' || String(s.current_level || '').toLowerCase().startsWith('graduated'))
          : (s.level?.includes(levelFilter) || s.current_level?.includes(levelFilter));
      
      let matchStatus = true;
      if (regStatusFilter === 'REGISTERED') matchStatus = s.has_registered === true;
      if (regStatusFilter === 'PENDING') matchStatus = s.has_registered !== true;

      return matchSearch && matchDept && matchLevel && matchStatus;
    });
  }, [verifiedRoster, searchTerm, departmentFilter, levelFilter, regStatusFilter, adminSession]);

  // Filtered Active Accounts
  const filteredAccounts = useMemo(() => {
    return activeAccounts.filter(s => {
      // Level authority guard
      if (adminSession && !canAccessLevel(adminSession, s.current_level)) {
        return false;
      }

      const matchSearch = 
        s.full_name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        s.registration_number?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        s.email?.toLowerCase().includes(searchTerm.toLowerCase());
      
      const matchDept = departmentFilter === 'ALL' || s.department === departmentFilter;
      const matchLevel = levelFilter === 'ALL' 
        ? true 
        : levelFilter === 'GRADUATED'
          ? Boolean(s.is_graduated || String(s.level || '').toLowerCase().startsWith('graduated') || String(s.status || '').toLowerCase() === 'graduated' || String(s.current_level || '').toLowerCase().startsWith('graduated'))
          : (s.current_level?.includes(levelFilter) || s.level?.includes(levelFilter));
      return matchSearch && matchDept && matchLevel;
    });
  }, [activeAccounts, searchTerm, departmentFilter, levelFilter, adminSession]);

  // =========================================================================
  // ACTIONS: VERIFIED ROSTER
  // =========================================================================

  // Add individual student to verified roster
  const handleAddRosterSubmit = async (e) => {
    e.preventDefault();
    if (!newRosterStudent.matricNumber || !newRosterStudent.matricNumber.trim()) {
      showNotification('Registration number is required.', 'error');
      return;
    }

    const payload = {
      ...newRosterStudent,
      level: newRosterStudent.level || (newStudentAcademic?.levelString || '100 Level'),
      email: newRosterStudent.email && newRosterStudent.email.trim() ? newRosterStudent.email.trim() : null
    };

    try {
      setIsSavingRoster(true);
      const res = await adminAddVerifiedStudent(payload);
      if (res.error) {
        showNotification(res.error.message, 'error');
      } else {
        showNotification(`Student ${payload.fullName || payload.surname} successfully added and synced to Supabase!`);
        setIsAddRosterModalOpen(false);
        setNewRosterStudent({
        surname: '',
        firstName: '',
        middleName: '',
        fullName: '',
        matricNumber: '',
        level: '',
        email: '',
        phone: '',
        department: 'Computer Science',
        faculty: 'School of Information & Communication Tech (SICT)',
        programme: 'B.Tech Computer Science',
        programmeDuration: 5
      });
      await loadData(true);
    }
  } finally {
    setIsSavingRoster(false);
  }
};

  // Revoke student registration (unlinks auth user and resets has_registered so student must register again)
  const handleResetRegistration = async (student) => {
    if (!window.confirm(`Are you sure you want to REVOKE registration for ${student.full_name} (${student.registration_number})?\n\nThis will unlink their portal login so they must register again at /register.\n\n(Note: To completely delete this user from the database, use the Delete button instead).`)) {
      return;
    }

    const res = await adminResetVerifiedStudentRegistration(student.registration_number);
    if (res.error) {
      showNotification(res.error.message, 'error');
    } else {
      showNotification(`Access revoked for ${student.full_name}. The student must now register again.`);
      loadData();
    }
  };

  // Revoke student departmental dues clearance (requires new payment)
  const handleAdminRevokeDues = async (student) => {
    const regNo = student.registration_number || student.matric || student.matric_number;
    if (!window.confirm(`Are you sure you want to REVOKE dues clearance for ${student.full_name} (${regNo})?\n\nThis will invalidate their clearance and require them to make a new dues payment.`)) {
      return;
    }
    const res = await adminRevokeStudentDues(regNo, 'Administrative clearance revocation by portal admin', adminSession);
    if (res.error) {
      showNotification(res.error.message || 'Failed to revoke dues', 'error');
    } else {
      showNotification(res.message || `Dues clearance revoked for ${regNo}.`);
      loadData();
    }
  };

  // Revoke student ID Card (requires new application & payment)
  const handleAdminRevokeIdCard = async (student) => {
    const regNo = student.registration_number || student.matric || student.matric_number;
    if (!window.confirm(`Are you sure you want to REVOKE the Student ID Card for ${student.full_name} (${regNo})?\n\nThis will invalidate their card and require a new application & payment.`)) {
      return;
    }
    const res = await adminRevokeStudentIdCard(regNo, 'Administrative ID card revocation by portal admin', adminSession);
    if (res.error) {
      showNotification(res.error.message || 'Failed to revoke ID card', 'error');
    } else {
      showNotification(res.message || `ID card revoked for ${regNo}.`);
      loadData();
    }
  };

  // Revoke student registration from active accounts table (allows student to re-register)
  const handleAdminResetRegistrationAccount = async (student) => {
    const regNo = student.registration_number || student.matric || student.matric_number;
    if (!window.confirm(`Are you sure you want to REVOKE registration for ${student.full_name} (${regNo})?\n\nThis will invalidate their login credentials and require them to register again at /register.\n\n(Note: To completely delete this user from the database, use the Delete button instead).`)) {
      return;
    }
    const res = await adminResetStudentRegistration(regNo, adminSession);
    if (res.error) {
      showNotification(res.error.message || 'Failed to reset registration', 'error');
    } else {
      showNotification(res.message || `Registration for ${regNo} has been revoked. Student must register again.`);
      loadData();
    }
  };

  // Mark student as Graduated (Class of Year)
  const handleAdminMarkGraduated = async (student) => {
    const regNo = student.registration_number || student.matric || student.matric_number;
    const defaultYear = student.expected_graduation_year || new Date().getFullYear();
    const promptYear = window.prompt(`Enter graduation year for ${student.full_name} (${regNo}):`, String(defaultYear));
    if (!promptYear) return;
    const res = await adminMarkStudentGraduation(regNo, promptYear, adminSession);
    if (res.error) {
      showNotification(res.error.message || 'Failed to mark as graduated', 'error');
    } else {
      showNotification(res.message || `Student marked as Graduated (Class of ${promptYear}).`);
      loadData();
    }
  };

  // Toggle Roster Status (Active / Inactive)
  const handleToggleRosterStatus = async (student) => {
    const res = await adminToggleVerifiedStudentStatus(student.registration_number);
    if (res.error) {
      showNotification(res.error.message, 'error');
    } else {
      showNotification(`Student ${student.full_name} is now ${res.status}.`);
      loadData();
    }
  };

  // Open Delete Confirmation Modal for either Active Account or Roster Student
  const handleDeleteUserClick = (student) => {
    setStudentToDelete(student);
    setIsDeleteModalOpen(true);
  };

  // Permanently delete student user from the database
  const handleConfirmDeleteUser = async () => {
    if (!studentToDelete) return;
    setIsDeleting(true);
    const reg = (studentToDelete.registration_number || studentToDelete.reg_no || studentToDelete.matric || studentToDelete.matric_number || studentToDelete.id || '').toUpperCase();
    const name = studentToDelete.full_name || studentToDelete.name || reg;

    try {
      const res = await adminDeleteStudent(studentToDelete, adminSession);
      if (res?.error) {
        showNotification(res.error.message || 'Failed to delete student from database', 'error');
      } else {
        showNotification(`Student ${name} (${reg}) has been permanently deleted from the database.`);
        setIsDeleteModalOpen(false);
        setStudentToDelete(null);
        await loadData(true);
      }
    } catch (err) {
      showNotification('Error deleting student user: ' + (err.message || 'Unknown error'), 'error');
    } finally {
      setIsDeleting(false);
    }
  };

  // =========================================================================
  // ACTIONS: BULK CSV IMPORT & DUPLICATE VALIDATION
  // =========================================================================

  // Parse CSV text with quote and comma boundary handling
  const parseCSVLine = (line) => {
    const result = [];
    let current = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const char = line[i];
      if (char === '"' || char === "'") {
        if (inQuotes && line[i + 1] === char) {
          current += char;
          i++; // skip escaped quote
        } else {
          inQuotes = !inQuotes;
        }
      } else if (char === ',' && !inQuotes) {
        result.push(current.trim().replace(/^["']|["']$/g, ''));
        current = '';
      } else {
        current += char;
      }
    }
    result.push(current.trim().replace(/^["']|["']$/g, ''));
    return result;
  };

  const parseCSVText = (text) => {
    const lines = text.split(/\r\n|\n/).filter(l => l.trim().length > 0);
    if (lines.length < 2) return [];

    const headers = parseCSVLine(lines[0]);
    const records = [];

    for (let i = 1; i < lines.length; i++) {
      const values = parseCSVLine(lines[i]);
      if (values.some(v => v.length > 0)) {
        const item = {};
        headers.forEach((h, idx) => {
          if (h) {
            item[h] = values[idx] !== undefined ? values[idx] : '';
          }
        });
        records.push(item);
      }
    }
    return records;
  };

  // Helper: re-run validation against current text, mappings, and mode
  const runCsvValidation = (text, mappings = null, mode = importMode) => {
    if (!text) return;
    const res = processStudentCsv(text, verifiedRoster, {
      mode,
      customMappings: mappings || customColumnMappings
    });

    setImportValidation(res);
    setParsedImportData(res.validRecords || []);
    if (!customColumnMappings && res.mappings) {
      setCustomColumnMappings(res.mappings);
    }
    if (res.needsManualMapping) {
      setShowMappingSettings(true);
    }
  };

  const handleFileUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setImportFileName(file.name);
    setImportValidation(null);
    setParsedImportData([]);
    setCustomColumnMappings(null);
    setShowMappingSettings(false);
    setImportActiveViewTab('valid');

    const reader = new FileReader();
    reader.onload = (event) => {
      const text = event.target.result;
      setRawCsvText(text);
      runCsvValidation(text, null, importMode);
    };
    reader.readAsText(file);
  };

  const handleMappingChange = (fieldKey, newHeader) => {
    const updated = {
      ...(customColumnMappings || importValidation?.mappings || {}),
      [fieldKey]: newHeader || null
    };
    setCustomColumnMappings(updated);
    runCsvValidation(rawCsvText, updated, importMode);
  };

  const handleModeChange = (newMode) => {
    setImportMode(newMode);
    runCsvValidation(rawCsvText, customColumnMappings, newMode);
  };

  const handleExecuteImport = async () => {
    if (!parsedImportData.length) return;
    setIsImporting(true);
    setImportProgressStatus(`Processing ${parsedImportData.length} records...`);

    const res = await adminImportVerifiedStudents(parsedImportData, {
      mode: importMode,
      onProgress: (status) => setImportProgressStatus(status)
    });

    setIsImporting(false);
    setImportProgressStatus('');

    if (res.error) {
      showNotification(res.error.message, 'error');
    } else {
      const modeText = importMode === 'update' 
        ? `Import completed: ${res.importedCount} added, ${res.updatedCount || 0} updated.`
        : `Successfully imported ${res.importedCount} students into the verified roster!`;
      showNotification(modeText);
      setIsImportModalOpen(false);
      setParsedImportData([]);
      setImportValidation(null);
      setImportFileName('');
      setRawCsvText('');
      setCustomColumnMappings(null);
      loadData();
    }
  };

  const downloadSampleCSV = () => {
    const csvContent = generateSampleCsvTemplate();
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', 'nacos_verified_students_template.csv');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const downloadErrorReport = () => {
    if (!importValidation) return;
    const csvContent = exportErrorReportCsv(importValidation.errors, importValidation.duplicates);
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `nacos_student_import_report_${Date.now()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // =========================================================================
  // ACTIONS: ACTIVE ACCOUNTS TAB
  // =========================================================================

  const handleToggleAccountStatus = async (student) => {
    const res = await adminToggleStudentStatus(student.id);
    if (res.error) {
      showNotification(res.error.message, 'error');
    } else {
      showNotification(`Student account ${student.is_active ? 'deactivated' : 'activated'}.`);
      loadData();
    }
  };

  const handleResetPassword = async (e) => {
    e.preventDefault();
    if (!newPasswordInput || !selectedStudent) return;
    const res = await adminResetStudentPassword(selectedStudent.id, newPasswordInput);
    if (res.error) {
      showNotification(res.error.message, 'error');
    } else {
      showNotification(`Password for ${selectedStudent.full_name} reset successfully.`);
      setIsResetPasswordModalOpen(false);
      setNewPasswordInput('');
    }
  };

  const handleAdminRegenerateId = (student) => {
    const idCardsStored = localStorage.getItem('nacos_id_cards_db');
    let idCards = [];
    if (idCardsStored) {
      try { idCards = JSON.parse(idCardsStored); } catch (e) {}
    }
    const matric = student.registration_number || student.matric;
    idCards = idCards.filter(c => c.registration_number !== matric);
    localStorage.setItem('nacos_id_cards_db', JSON.stringify(idCards));
    showNotification(`Student ID card for ${student.full_name} (${matric}) invalidated & regenerated with template 2026.1.`);
  };

  // =========================================================================
  // ACTIONS: ACCOUNT RECOVERY REQUESTS
  // =========================================================================

  const handleReviewRecoveryRequest = async (request, status) => {
    const note = status === 'approved'
      ? (window.prompt('Add a note (optional):') || '')
      : (window.prompt('Rejection reason:') || '');

    const res = await reviewRecoveryRequest(request.id, status, note, currentUser?.id);
    if (res.error) {
      showNotification(res.error.message, 'error');
    } else {
      showNotification(`Recovery request ${status} for ${request.registration_number}.`);
      setSelectedRecoveryRequest(null);
      setRecoveryReviewNote('');
      loadData();
    }
  };

  return (
    <PortalAdminLayout>
      <div className="space-y-6">
        
        {/* Header Banner */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-6 rounded-[var(--radius-card)] bg-white dark:bg-[#083002] border border-gray-200 dark:border-[#138601]/30 shadow-sm">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <Users className="w-6 h-6 text-[#138601] dark:text-[#4bd043]" />
              <h1 className="text-xl sm:text-2xl font-bold text-gray-900 dark:text-white tracking-tight">
                Student Roster & Controlled Registration
              </h1>
            </div>
            <p className="text-xs text-gray-500 dark:text-green-100/70">
              Active Academic Session: <strong className="text-gray-800 dark:text-white">{getActiveAcademicSession()}</strong> • Department of Computer Science, FUTO
            </p>
          </div>

          {/* Action Buttons & Live Database Sync */}
          <div className="flex flex-wrap items-center gap-2.5">
            {/* Live Database Sync Status Indicator */}
            <div 
              className="flex items-center gap-2 px-3 py-2 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/50 text-[11px] font-semibold text-emerald-800 dark:text-emerald-300"
              title={lastSynced ? `Synchronized live with database at ${lastSynced.toLocaleTimeString()}` : 'Live Supabase real-time sync'}
            >
              <span className={`w-2 h-2 rounded-full ${isLiveConnected ? 'bg-emerald-500 animate-pulse' : 'bg-amber-400'}`} />
              <span>{isLiveConnected ? 'Live Sync Active' : 'Live Sync'}</span>
            </div>

            <button
              type="button"
              onClick={() => loadData(false)}
              disabled={isRefreshing}
              title="Synchronize registry immediately with live database"
              className="px-3.5 py-2 min-h-[40px] text-xs font-semibold text-gray-700 dark:text-gray-200 bg-gray-100 hover:bg-gray-200 dark:bg-[#041801] dark:hover:bg-[#062402] border border-gray-300 dark:border-[#138601]/40 rounded-lg transition-colors cursor-pointer inline-flex items-center gap-1.5 disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin text-[#138601]' : ''}`} />
              <span>{isRefreshing ? 'Syncing...' : 'Sync Live'}</span>
            </button>

            <button
              onClick={() => setIsImportModalOpen(true)}
              className="px-4 py-2.5 min-h-[40px] text-xs font-semibold text-gray-800 dark:text-white bg-gray-100 hover:bg-gray-200 dark:bg-[#041801] dark:hover:bg-[#062402] border border-gray-300 dark:border-[#138601]/40 rounded-lg transition-colors cursor-pointer inline-flex items-center gap-1.5"
            >
              <FileSpreadsheet className="w-4 h-4 text-[#138601]" />
              <span>Import Roster (CSV)</span>
            </button>

            <button
              onClick={() => setIsAddRosterModalOpen(true)}
              className="px-4 py-2.5 min-h-[40px] text-xs font-semibold text-white bg-[#138601] hover:bg-[#0f6c01] rounded-lg shadow-sm transition-colors cursor-pointer inline-flex items-center gap-1.5"
            >
              <UserPlus className="w-4 h-4" />
              <span>Add Student</span>
            </button>
          </div>
        </div>

        {/* Level Restriction Alert Banner */}
        {adminSession?.assigned_level && adminSession.assigned_level !== 'all' && !adminSession.is_super_admin && (
          <div className="p-4 rounded bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800/60 flex items-center justify-between gap-3 text-amber-900 dark:text-amber-200 text-xs">
            <div className="flex items-center gap-2.5">
              <Lock className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
              <span>
                <strong>Academic Scope Restriction Active:</strong> Student roster access is restricted to <strong>{adminSession.assigned_level} Level</strong> records.
              </span>
            </div>
            <span className="px-2.5 py-0.5 rounded font-bold uppercase text-[10px] bg-amber-200 dark:bg-amber-900/60 text-amber-800 dark:text-amber-200 border border-amber-300 dark:border-amber-700">
              {adminSession.assigned_level}L Coordinator
            </span>
          </div>
        )}

        {/* Feedback Alert */}
        {feedback.message && (
          <div className={`p-3.5 rounded text-xs font-semibold flex items-center gap-2 shadow-sm ${
            feedback.type === 'error' 
              ? 'bg-red-50 text-red-700 border border-red-200' 
              : 'bg-green-50 text-green-800 border border-green-200'
          }`}>
            {feedback.type === 'error' ? <XCircle className="w-4 h-4 shrink-0" /> : <CheckCircle className="w-4 h-4 shrink-0 text-[#138601]" />}
            <span>{feedback.message}</span>
          </div>
        )}

        {/* Tabs: Verified Department Roster vs Active Portal Accounts */}
        <div className="flex items-center gap-3 border-b border-gray-200 dark:border-[#138601]/30">
          <button
            onClick={() => {
              setActiveTab('roster');
              setSearchParams({ tab: 'roster' });
            }}
            className={`pb-3 px-2 text-xs font-bold transition-all relative inline-flex items-center gap-2 cursor-pointer ${
              activeTab === 'roster'
                ? 'text-[#138601] dark:text-[#4bd043]'
                : 'text-gray-500 hover:text-gray-800 dark:text-gray-400 dark:hover:text-white'
            }`}
          >
            <ShieldCheck className="w-4 h-4" />
            <span>Verified Department Roster</span>
            <span className="px-2 py-0.5 rounded text-[10px] bg-gray-100 dark:bg-[#041801] text-gray-700 dark:text-gray-300 font-bold">
              {verifiedRoster.length}
            </span>
            {activeTab === 'roster' && (
              <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-[#138601] dark:bg-[#4bd043]" />
            )}
          </button>

          <button
            onClick={() => {
              setActiveTab('accounts');
              setSearchParams({ tab: 'accounts' });
            }}
            className={`pb-3 px-2 text-xs font-bold transition-all relative inline-flex items-center gap-2 cursor-pointer ${
              activeTab === 'accounts'
                ? 'text-[#138601] dark:text-[#4bd043]'
                : 'text-gray-500 hover:text-gray-800 dark:text-gray-400 dark:hover:text-white'
            }`}
          >
            <UserCheck className="w-4 h-4" />
            <span>Active Enrolled Accounts</span>
            <span className="px-2 py-0.5 rounded text-[10px] bg-gray-100 dark:bg-[#041801] text-gray-700 dark:text-gray-300 font-bold">
              {activeAccounts.length}
            </span>
            {activeTab === 'accounts' && (
              <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-[#138601] dark:bg-[#4bd043]" />
            )}
          </button>

          <button
            onClick={() => {
              setActiveTab('recovery');
              setSearchParams({ tab: 'recovery' });
            }}
            className={`pb-3 px-2 text-xs font-bold transition-all relative inline-flex items-center gap-2 cursor-pointer ${
              activeTab === 'recovery'
                ? 'text-[#138601] dark:text-[#4bd043]'
                : 'text-gray-500 hover:text-gray-800 dark:text-gray-400 dark:hover:text-white'
            }`}
          >
            <AlertTriangle className="w-4 h-4" />
            <span>Recovery Requests</span>
            {recoveryRequests.filter(r => r.status === 'pending').length > 0 && (
              <span className="px-2 py-0.5 rounded text-[10px] bg-amber-100 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 font-bold">
                {recoveryRequests.filter(r => r.status === 'pending').length}
              </span>
            )}
            {activeTab === 'recovery' && (
              <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-[#138601] dark:bg-[#4bd043]" />
            )}
          </button>
        </div>

        {/* Search & Filter Controls */}
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          {/* Search bar */}
          <div className="sm:col-span-2 relative">
            <Search className="absolute left-3.5 top-3.5 w-4 h-4 text-gray-400" />
            <input
              type="text"
              placeholder="Search by student name, registration number, or email..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-10 pr-4 py-2.5 text-xs rounded border border-gray-300 dark:border-[#138601]/30 bg-white dark:bg-[#083002] text-gray-900 dark:text-white placeholder-gray-400 outline-none focus:border-[#138601]"
            />
          </div>

          {/* Level Filter */}
          <div className="relative">
            <select
              disabled={Boolean(adminSession?.assigned_level && adminSession.assigned_level !== 'all' && !adminSession.is_super_admin)}
              value={levelFilter}
              onChange={(e) => setLevelFilter(e.target.value)}
              className={`w-full px-3.5 py-2.5 text-xs rounded border border-gray-300 dark:border-[#138601]/30 bg-white dark:bg-[#083002] text-gray-900 dark:text-white outline-none focus:border-[#138601] ${
                adminSession?.assigned_level && adminSession.assigned_level !== 'all' && !adminSession.is_super_admin ? 'opacity-75 cursor-not-allowed font-bold' : ''
              }`}
            >
              {adminSession?.assigned_level && adminSession.assigned_level !== 'all' && !adminSession.is_super_admin ? (
                <option value={adminSession.assigned_level.replace(/[^0-9]/g, '')}>
                  {adminSession.assigned_level} Level Only (Locked)
                </option>
              ) : (
                <>
                  <option value="ALL">All Academic Levels</option>
                  <option value="100">100 Level</option>
                  <option value="200">200 Level</option>
                  <option value="300">300 Level</option>
                  <option value="400">400 Level</option>
                  <option value="500">500 Level</option>
                  <option value="GRADUATED">Alumni / Graduated</option>
                </>
              )}
            </select>
          </div>

          {/* Registration Status Filter (Active on Roster tab) */}
          {activeTab === 'roster' ? (
            <div className="relative">
              <select
                value={regStatusFilter}
                onChange={(e) => setRegStatusFilter(e.target.value)}
                className="w-full px-3.5 py-2.5 text-xs rounded border border-gray-300 dark:border-[#138601]/30 bg-white dark:bg-[#083002] text-gray-900 dark:text-white outline-none focus:border-[#138601]"
              >
                <option value="ALL">All Registration States</option>
                <option value="REGISTERED">Registered Users Only</option>
                <option value="PENDING">Pending Registration</option>
              </select>
            </div>
          ) : (
            <div className="relative">
              <select
                value={departmentFilter}
                onChange={(e) => setDepartmentFilter(e.target.value)}
                className="w-full px-3.5 py-2.5 text-xs rounded border border-gray-300 dark:border-[#138601]/30 bg-white dark:bg-[#083002] text-gray-900 dark:text-white outline-none focus:border-[#138601]"
              >
                <option value="ALL">All Departments</option>
                <option value="Computer Science">Computer Science</option>
                <option value="Software Engineering">Software Engineering</option>
                <option value="Cyber Security">Cyber Security</option>
                <option value="Information Technology">Information Technology</option>
              </select>
            </div>
          )}
        </div>

        {/* =========================================================================
            TAB 1: VERIFIED DEPARTMENT ROSTER
            ========================================================================= */}
        {activeTab === 'roster' && (
          <div className="rounded bg-white dark:bg-[#083002] border border-gray-200 dark:border-[#138601]/30 overflow-x-auto shadow-sm">
            <table className="w-full text-left text-xs">
              <thead className="bg-gray-50 dark:bg-[#041801] text-gray-500 dark:text-green-200/70 border-b border-gray-200 dark:border-[#138601]/30 uppercase tracking-wider text-[10px]">
                <tr>
                  <th className="py-3.5 px-4">Student & Reg No</th>
                  <th className="py-3.5 px-4">Department & Level</th>
                  <th className="py-3.5 px-4">Session</th>
                  <th className="py-3.5 px-4">Portal Registration</th>
                  <th className="py-3.5 px-4">Roster Status</th>
                  <th className="py-3.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 dark:divide-[#138601]/20">
                {filteredRoster.length === 0 ? (
                  <tr>
                    <td colSpan="6" className="py-10 text-center text-gray-500">
                      No verified students found matching your search.
                    </td>
                  </tr>
                ) : (
                  filteredRoster.map((s) => (
                    <tr key={s.id || s.registration_number} className="hover:bg-gray-50/50 dark:hover:bg-[#041801]/50 transition-colors">
                      <td className="py-3.5 px-4">
                        <div className="font-bold text-gray-900 dark:text-white">{s.full_name}</div>
                        <div className="text-[11px] font-mono text-gray-500 dark:text-green-100/70">{s.registration_number}</div>
                        <div className="text-[10px] text-gray-400">{s.email}</div>
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="font-semibold text-gray-800 dark:text-gray-200">{s.programme || s.department}</div>
                        <span className="inline-block mt-0.5 px-2 py-0.5 rounded font-bold text-[10px] bg-[#138601]/10 text-[#138601] dark:text-[#4bd043] border border-[#138601]/20">
                          {s.level}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 font-mono text-gray-700 dark:text-green-100/80">
                        {s.academic_session || '2024/2025'}
                      </td>
                      <td className="py-3.5 px-4">
                        {s.has_registered ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded text-[10px] font-bold bg-green-100 dark:bg-green-950/50 text-green-800 dark:text-green-300 border border-green-200 dark:border-green-800/40">
                            <BadgeCheck className="w-3.5 h-3.5 text-green-600 dark:text-green-400" />
                            <span>Registered</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded text-[10px] font-bold bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800/40">
                            <span>Pending Sign-up</span>
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 px-4">
                        <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold ${
                          s.status === 'active' 
                            ? 'bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-300' 
                            : 'bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-300'
                        }`}>
                          {s.status === 'active' ? 'Active Roster' : 'Suspended'}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          {/* Reset Registration (Only if registered) */}
                          {s.has_registered && (
                            <button
                              title="Reset Registration (Allow re-registering)"
                              onClick={() => handleResetRegistration(s)}
                              className="p-1.5 rounded hover:bg-amber-100 dark:hover:bg-amber-950/50 text-amber-700 dark:text-amber-400 transition-colors"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                            </button>
                          )}

                          {/* Toggle Active / Inactive status */}
                          <button
                            title={s.status === 'active' ? 'Deactivate Student' : 'Activate Student'}
                            onClick={() => handleToggleRosterStatus(s)}
                            className={`p-1.5 rounded hover:bg-gray-100 dark:hover:bg-[#041801] transition-colors ${
                              s.status === 'active' ? 'text-red-600' : 'text-green-600'
                            }`}
                          >
                            {s.status === 'active' ? <XCircle className="w-3.5 h-3.5" /> : <CheckCircle className="w-3.5 h-3.5" />}
                          </button>

                          {/* Delete from roster & database */}
                          <button
                            title="Delete Student from Database"
                            onClick={() => handleDeleteUserClick(s)}
                            className="p-1.5 rounded hover:bg-red-100 dark:hover:bg-red-950/40 text-red-600 transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* =========================================================================
            TAB 2: ACTIVE PORTAL ACCOUNTS (Registered Users with Login Credentials)
            ========================================================================= */}
        {activeTab === 'accounts' && (
          <div className="rounded bg-white dark:bg-[#083002] border border-gray-200 dark:border-[#138601]/30 overflow-x-auto shadow-sm">
            <table className="w-full text-left text-xs">
              <thead className="bg-gray-50 dark:bg-[#041801] text-gray-500 dark:text-green-200/70 border-b border-gray-200 dark:border-[#138601]/30 uppercase tracking-wider text-[10px]">
                <tr>
                  <th className="py-3 px-4">Student & Reg No</th>
                  <th className="py-3 px-4">Admission</th>
                  <th className="py-3 px-4">Calculated Level</th>
                  <th className="py-3 px-4">Programme & Duration</th>
                  <th className="py-3 px-4">Graduation</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 dark:divide-[#138601]/20">
                {filteredAccounts.length === 0 ? (
                  <tr>
                    <td colSpan="7" className="py-8 text-center text-gray-500">
                      No registered student accounts found.
                    </td>
                  </tr>
                ) : (
                  filteredAccounts.map((s) => (
                    <tr key={s.id} className="hover:bg-gray-50/50 dark:hover:bg-[#041801]/50 transition-colors">
                      <td className="py-3.5 px-4">
                        <div className="font-bold text-gray-900 dark:text-white">{s.full_name}</div>
                        <div className="text-[11px] font-mono text-gray-500 dark:text-green-100/70">{s.registration_number}</div>
                        <div className="text-[10px] text-gray-400">{s.email}</div>
                      </td>
                      <td className="py-3.5 px-4 font-bold text-[#138601] dark:text-[#4bd043]">
                        {s.admission_year}
                      </td>
                      <td className="py-3.5 px-4">
                        <span className="inline-block px-2.5 py-1 rounded font-bold text-[11px] bg-[#138601]/10 text-[#138601] dark:text-[#4bd043] border border-[#138601]/20">
                          {s.current_level}
                        </span>
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="font-medium text-gray-800 dark:text-gray-200">{s.programme}</div>
                        <div className="text-[10px] text-gray-400">{s.programme_duration} Years Duration</div>
                      </td>
                      <td className="py-3.5 px-4 font-semibold text-gray-900 dark:text-white">
                        {s.expected_graduation_year}
                      </td>
                      <td className="py-3.5 px-4">
                        {s.is_graduated || String(s.level || '').toLowerCase().startsWith('graduated') || String(s.status || '').toLowerCase() === 'graduated' ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-purple-100 dark:bg-purple-950/50 text-purple-800 dark:text-purple-300 border border-purple-200 dark:border-purple-800/40">
                            <Award className="w-3 h-3 text-purple-600" />
                            <span>Graduated ({s.graduation_year || s.expected_graduation_year || 'Alumni'})</span>
                          </span>
                        ) : (
                          <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold ${
                            s.is_active !== false && s.status !== 'suspended' && s.status !== 'deactivated'
                              ? 'bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-300' 
                              : 'bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-300'
                          }`}>
                            {s.is_active !== false && s.status !== 'suspended' && s.status !== 'deactivated' ? 'Active Enrolled' : 'Suspended'}
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            title="View Profile"
                            onClick={() => setSelectedStudent(s)}
                            className="p-1.5 rounded hover:bg-gray-100 dark:hover:bg-[#041801] text-gray-600 dark:text-gray-300"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                          <button
                            title="Edit Information"
                            onClick={() => {
                              setEditStudentData({ ...s });
                              setIsEditModalOpen(true);
                            }}
                            className="p-1.5 rounded hover:bg-gray-100 dark:hover:bg-[#041801] text-blue-600 dark:text-blue-400"
                          >
                            <Edit className="w-3.5 h-3.5" />
                          </button>
                          <button
                            title="Reset Password"
                            onClick={() => {
                              setSelectedStudent(s);
                              setIsResetPasswordModalOpen(true);
                            }}
                            className="p-1.5 rounded hover:bg-gray-100 dark:hover:bg-[#041801] text-amber-600 dark:text-amber-400"
                          >
                            <KeyRound className="w-3.5 h-3.5" />
                          </button>
                          <button
                            title="Regenerate ID Card"
                            onClick={() => handleAdminRegenerateId(s)}
                            className="p-1.5 rounded hover:bg-gray-100 dark:hover:bg-[#041801] text-emerald-600 dark:text-emerald-400"
                          >
                            <ShieldCheck className="w-3.5 h-3.5" />
                          </button>
                          <button
                            title="Revoke Dues Clearance (Requires re-payment)"
                            onClick={() => handleAdminRevokeDues(s)}
                            className="p-1.5 rounded hover:bg-amber-100 dark:hover:bg-amber-950/40 text-amber-600 dark:text-amber-400"
                          >
                            <CreditCard className="w-3.5 h-3.5" />
                          </button>
                          <button
                            title="Revoke ID Card (Requires re-application & payment)"
                            onClick={() => handleAdminRevokeIdCard(s)}
                            className="p-1.5 rounded hover:bg-red-100 dark:hover:bg-red-950/40 text-red-600 dark:text-red-400"
                          >
                            <ShieldAlert className="w-3.5 h-3.5" />
                          </button>
                          <button
                            title="Revoke Access / Reset Registration (Student must register again)"
                            onClick={() => handleAdminResetRegistrationAccount(s)}
                            className="p-1.5 rounded hover:bg-orange-100 dark:hover:bg-orange-950/40 text-orange-600 dark:text-orange-400"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                          </button>
                          {!s.is_graduated && !String(s.level || '').toLowerCase().startsWith('graduated') && String(s.status || '').toLowerCase() !== 'graduated' && (
                            <button
                              title="Mark as Graduated / Alumni"
                              onClick={() => handleAdminMarkGraduated(s)}
                              className="p-1.5 rounded hover:bg-purple-100 dark:hover:bg-purple-950/40 text-purple-600 dark:text-purple-400"
                            >
                              <Award className="w-3.5 h-3.5" />
                            </button>
                          )}
                          <button
                            title={s.is_active ? 'Deactivate Student' : 'Activate Student'}
                            onClick={() => handleToggleAccountStatus(s)}
                            className={`p-1.5 rounded hover:bg-gray-100 dark:hover:bg-[#041801] ${
                              s.is_active ? 'text-red-600' : 'text-green-600'
                            }`}
                          >
                            {s.is_active ? <XCircle className="w-3.5 h-3.5" /> : <CheckCircle className="w-3.5 h-3.5" />}
                          </button>

                          {/* Permanently Delete User from Database */}
                          <button
                            title="Permanently Delete User from Database"
                            onClick={() => handleDeleteUserClick(s)}
                            className="p-1.5 rounded hover:bg-red-100 dark:hover:bg-red-950/60 text-red-600 dark:text-red-400 transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* =========================================================================
            TAB 3: ACCOUNT RECOVERY REQUESTS
            ========================================================================= */}
        {activeTab === 'recovery' && (
          <div className="rounded bg-white dark:bg-[#083002] border border-gray-200 dark:border-[#138601]/30 overflow-x-auto shadow-sm">
            <table className="w-full text-left text-xs">
              <thead className="bg-gray-50 dark:bg-[#041801] text-gray-500 dark:text-green-200/70 border-b border-gray-200 dark:border-[#138601]/30 uppercase tracking-wider text-[10px]">
                <tr>
                  <th className="py-3.5 px-4">Student & Reg No</th>
                  <th className="py-3.5 px-4">Requested Changes</th>
                  <th className="py-3.5 px-4">Reason</th>
                  <th className="py-3.5 px-4">Status</th>
                  <th className="py-3.5 px-4">Date</th>
                  <th className="py-3.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 dark:divide-[#138601]/20">
                {recoveryRequests.length === 0 ? (
                  <tr>
                    <td colSpan="6" className="py-10 text-center text-gray-500">
                      No account recovery requests found.
                    </td>
                  </tr>
                ) : (
                  recoveryRequests.map((r) => (
                    <tr key={r.id} className="hover:bg-gray-50/50 dark:hover:bg-[#041801]/50 transition-colors">
                      <td className="py-3.5 px-4">
                        <div className="font-bold text-gray-900 dark:text-white">{r.full_name || 'Unknown'}</div>
                        <div className="text-[11px] font-mono text-gray-500 dark:text-green-100/70">{r.registration_number}</div>
                      </td>
                      <td className="py-3.5 px-4">
                        {r.requested_email && (
                          <div className="text-[11px] text-gray-700 dark:text-gray-300">
                            Email: <span className="font-semibold">{r.requested_email}</span>
                          </div>
                        )}
                        {r.requested_phone && (
                          <div className="text-[11px] text-gray-700 dark:text-gray-300">
                            Phone: <span className="font-semibold">{r.requested_phone}</span>
                          </div>
                        )}
                        {!r.requested_email && !r.requested_phone && (
                          <span className="text-[11px] text-gray-400">No contact changes requested</span>
                        )}
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="text-[11px] text-gray-700 dark:text-gray-300 max-w-[200px] truncate" title={r.reason}>
                          {r.reason}
                        </div>
                      </td>
                      <td className="py-3.5 px-4">
                        <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold ${
                          r.status === 'pending'
                            ? 'bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-300'
                            : r.status === 'approved'
                            ? 'bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-300'
                            : 'bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-300'
                        }`}>
                          {r.status === 'pending' && <Clock className="w-3 h-3" />}
                          {r.status === 'approved' && <BadgeCheck className="w-3.5 h-3.5 text-green-600" />}
                          {r.status === 'rejected' && <XCircle className="w-3 h-3" />}
                          <span className="capitalize">{r.status}</span>
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-[11px] text-gray-500">
                        {r.created_at ? new Date(r.created_at).toLocaleDateString() : '-'}
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        {r.status === 'pending' && (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              title="Approve Recovery Request"
                              onClick={() => handleReviewRecoveryRequest(r, 'approved')}
                              className="p-1.5 rounded hover:bg-green-100 dark:hover:bg-green-950/40 text-green-600 transition-colors"
                            >
                              <CheckCircle className="w-3.5 h-3.5" />
                            </button>
                            <button
                              title="Reject Recovery Request"
                              onClick={() => handleReviewRecoveryRequest(r, 'rejected')}
                              className="p-1.5 rounded hover:bg-red-100 dark:hover:bg-red-950/40 text-red-600 transition-colors"
                            >
                              <XCircle className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* =========================================================================
            MODAL 1: BULK CSV IMPORT & DUPLICATE VALIDATION
            ========================================================================= */}
        {isImportModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm overflow-y-auto">
            <div className="max-w-2xl w-full p-6 sm:p-7 rounded-[var(--radius-card)] bg-white dark:bg-[#083002] border border-gray-200 dark:border-[#138601]/30 shadow-2xl space-y-5 my-8 max-h-[92vh] flex flex-col">
              
              {/* Modal Header */}
              <div className="flex items-center justify-between pb-3 border-b border-gray-100 dark:border-[#138601]/20 shrink-0">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-[var(--radius-control)] bg-green-50 dark:bg-green-950/40 text-[#138601] flex items-center justify-center border border-green-200 dark:border-green-800/40">
                    <FileSpreadsheet className="w-4 h-4" />
                  </div>
                  <div>
                    <h2 className="text-base font-bold text-gray-900 dark:text-white leading-tight">
                      Intelligent Student CSV Importer
                    </h2>
                    <p className="text-[11px] text-gray-500 dark:text-gray-400">
                      Smart column detection • Email strictly optional • Ground-truth database synchronization
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => {
                    setIsImportModalOpen(false);
                    setImportValidation(null);
                    setParsedImportData([]);
                    setImportFileName('');
                    setRawCsvText('');
                    setCustomColumnMappings(null);
                  }}
                  className="text-gray-400 hover:text-gray-600 dark:hover:text-white text-base cursor-pointer p-1"
                >
                  ✕
                </button>
              </div>

              {/* Scrollable Modal Content */}
              <div className="space-y-4 overflow-y-auto pr-1 flex-1">
                
                {/* Guidelines & Field Requirements Box */}
                <div className="p-3.5 rounded-[var(--radius-button)] bg-gray-50 dark:bg-[#041801] border border-gray-200 dark:border-[#138601]/20 space-y-2 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold text-gray-800 dark:text-gray-200 flex items-center gap-1.5">
                      <HelpCircle className="w-3.5 h-3.5 text-[#138601]" />
                      <span>Accepted Fields & Data Rules</span>
                    </span>
                    <button
                      type="button"
                      onClick={downloadSampleCSV}
                      className="text-[#138601] dark:text-[#4bd043] font-bold hover:underline inline-flex items-center gap-1 cursor-pointer text-[11px]"
                    >
                      <Download className="w-3 h-3" />
                      <span>Download Sample CSV Template</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1 text-[11px]">
                    <div className="p-2 rounded bg-white dark:bg-[#083002] border border-gray-200/80 dark:border-white/5 space-y-0.5">
                      <span className="font-bold text-[#138601] block">Required Information:</span>
                      <p className="text-gray-600 dark:text-gray-300">
                        • <strong>Registration Number</strong> (Matric No / Reg No)<br />
                        • <strong>First Name</strong> & <strong>Last Name</strong> (or Full Name)<br />
                        • <strong>Current Level</strong> (100–600, 100L, 200 Level)
                      </p>
                    </div>

                    <div className="p-2 rounded bg-white dark:bg-[#083002] border border-gray-200/80 dark:border-white/5 space-y-0.5">
                      <span className="font-bold text-slate-700 dark:text-slate-300 block">Optional Information:</span>
                      <p className="text-gray-600 dark:text-gray-300">
                        • <strong>Email</strong> (100% Optional — students without email import successfully)<br />
                        • <strong>Middle Name</strong> & <strong>Phone Number</strong>
                      </p>
                    </div>
                  </div>
                </div>

                {/* File Upload Zone */}
                <div 
                  onClick={() => fileInputRef.current?.click()}
                  className={`border-2 border-dashed rounded-[var(--radius-card)] p-5 text-center cursor-pointer transition-all ${
                    importFileName
                      ? 'border-[#138601] bg-green-50/40 dark:bg-green-950/20'
                      : 'border-gray-300 dark:border-[#138601]/40 hover:border-[#138601] bg-gray-50/50 dark:bg-[#041801]/50'
                  }`}
                >
                  <input 
                    type="file" 
                    ref={fileInputRef} 
                    onChange={handleFileUpload} 
                    accept=".csv,text/csv" 
                    className="hidden" 
                  />
                  <Upload className={`w-7 h-7 mx-auto mb-1.5 ${importFileName ? 'text-[#138601]' : 'text-gray-400'}`} />
                  <div className="text-xs font-semibold text-gray-700 dark:text-green-200">
                    {importFileName ? (
                      <span className="font-mono text-[#138601] font-bold">{importFileName}</span>
                    ) : (
                      'Click to select student CSV or drag and drop here'
                    )}
                  </div>
                  <p className="text-[10px] text-gray-400 mt-0.5">
                    {importFileName ? 'Click to select a different file' : 'Accepts UTF-8 CSV with any common column header names'}
                  </p>
                </div>

                {/* Preview & Validation Details */}
                {importValidation && (
                  <div className="space-y-4 pt-1">
                    
                    {/* Import Mode Selector & Mapping Toggle */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3 rounded-[var(--radius-button)] bg-slate-50 dark:bg-[#041801] border border-slate-200 dark:border-[#138601]/20">
                      <div>
                        <span className="text-xs font-bold text-slate-700 dark:text-slate-200 block">
                          Import Mode:
                        </span>
                        <div className="flex items-center gap-4 mt-1 text-xs">
                          <label className="flex items-center gap-1.5 cursor-pointer">
                            <input
                              type="radio"
                              name="importMode"
                              value="add_only"
                              checked={importMode === 'add_only'}
                              onChange={() => handleModeChange('add_only')}
                              className="text-[#138601] focus:ring-[#138601]"
                            />
                            <span>Add New Only (Skip duplicates)</span>
                          </label>

                          <label className="flex items-center gap-1.5 cursor-pointer">
                            <input
                              type="radio"
                              name="importMode"
                              value="update"
                              checked={importMode === 'update'}
                              onChange={() => handleModeChange('update')}
                              className="text-[#138601] focus:ring-[#138601]"
                            />
                            <span>Update Existing Students</span>
                          </label>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => setShowMappingSettings(!showMappingSettings)}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[var(--radius-control)] text-xs font-semibold bg-white dark:bg-[#083002] border border-gray-200 dark:border-white/10 text-gray-700 dark:text-gray-200 hover:bg-gray-100 cursor-pointer shrink-0 self-start sm:self-auto"
                      >
                        <Settings2 className="w-3.5 h-3.5 text-[#138601]" />
                        <span>{showMappingSettings ? 'Hide Mapping' : 'Adjust Column Mappings'}</span>
                      </button>
                    </div>

                    {/* Column Mapping Selector (When toggled or when auto-detection is incomplete) */}
                    {(showMappingSettings || importValidation.needsManualMapping) && (
                      <div className="p-4 rounded-[var(--radius-card)] bg-white dark:bg-[#062402] border border-[#138601]/30 shadow-xs space-y-3 text-xs">
                        <div className="flex items-center justify-between pb-2 border-b border-gray-100 dark:border-white/10">
                          <span className="font-bold text-gray-800 dark:text-white">
                            Detected Column Headers & Target Mapping:
                          </span>
                          <span className="text-[11px] text-gray-400">
                            CSV Headers: {importValidation.headers?.length || 0} columns found
                          </span>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          {[
                            { key: 'registration_number', label: 'Registration Number *', required: true },
                            { key: 'first_name', label: 'First Name *', required: true },
                            { key: 'last_name', label: 'Last Name / Surname *', required: true },
                            { key: 'middle_name', label: 'Middle Name (Optional)', required: false },
                            { key: 'full_name', label: 'Full Name (Fallback)', required: false },
                            { key: 'level', label: 'Current Level *', required: true },
                            { key: 'email', label: 'Email Address (Optional)', required: false },
                            { key: 'phone', label: 'Phone Number (Optional)', required: false }
                          ].map(f => (
                            <div key={f.key}>
                              <label className="block text-[11px] font-bold text-gray-700 dark:text-gray-300 mb-1">
                                {f.label}
                              </label>
                              <select
                                value={(customColumnMappings && customColumnMappings[f.key]) || (importValidation.mappings && importValidation.mappings[f.key]) || ''}
                                onChange={(e) => handleMappingChange(f.key, e.target.value)}
                                className={`w-full px-2.5 py-1.5 rounded-[var(--radius-control)] border text-xs bg-gray-50 dark:bg-[#041801] text-gray-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-[#138601] ${
                                  f.required && !((customColumnMappings && customColumnMappings[f.key]) || (importValidation.mappings && importValidation.mappings[f.key]))
                                    ? 'border-red-400 dark:border-red-600'
                                    : 'border-gray-200 dark:border-white/10'
                                }`}
                              >
                                <option value="">(Not in CSV / None)</option>
                                {importValidation.headers?.map(h => (
                                  <option key={h} value={h}>{h}</option>
                                ))}
                              </select>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Stats Summary Cards */}
                    <div className="grid grid-cols-4 gap-2 text-center text-xs">
                      <div className="p-2.5 rounded-[var(--radius-control)] bg-slate-50 dark:bg-[#041801] border border-slate-200 dark:border-white/10">
                        <span className="block text-[10px] text-slate-500 font-semibold uppercase">Total Rows</span>
                        <strong className="text-base text-slate-900 dark:text-white font-bold">{importValidation.summary?.total || 0}</strong>
                      </div>

                      <div className="p-2.5 rounded-[var(--radius-control)] bg-green-50 dark:bg-green-950/30 border border-green-200 dark:border-green-800/40">
                        <span className="block text-[10px] text-green-700 dark:text-green-300 font-semibold uppercase">Valid Ready</span>
                        <strong className="text-base text-green-900 dark:text-green-200 font-bold">{importValidation.summary?.validCount || 0}</strong>
                      </div>

                      <div className="p-2.5 rounded-[var(--radius-control)] bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/40">
                        <span className="block text-[10px] text-amber-700 dark:text-amber-300 font-semibold uppercase">Duplicates</span>
                        <strong className="text-base text-amber-900 dark:text-amber-200 font-bold">{importValidation.summary?.duplicateCount || 0}</strong>
                      </div>

                      <div className="p-2.5 rounded-[var(--radius-control)] bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-800/40">
                        <span className="block text-[10px] text-red-700 dark:text-red-300 font-semibold uppercase">Row Errors</span>
                        <strong className="text-base text-red-900 dark:text-red-200 font-bold">{importValidation.summary?.errorCount || 0}</strong>
                      </div>
                    </div>

                    {/* Navigation Tabs for Preview vs Duplicates vs Errors */}
                    <div className="flex items-center justify-between border-b border-gray-200 dark:border-white/10 pt-1">
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => setImportActiveViewTab('valid')}
                          className={`px-3 py-1.5 text-xs font-bold border-b-2 transition-colors cursor-pointer ${
                            importActiveViewTab === 'valid'
                              ? 'border-[#138601] text-[#138601] dark:text-[#4bd043]'
                              : 'border-transparent text-gray-500 hover:text-gray-800 dark:hover:text-white'
                          }`}
                        >
                          Valid Ready ({importValidation.validRecords?.length || 0})
                        </button>

                        <button
                          type="button"
                          onClick={() => setImportActiveViewTab('duplicates')}
                          className={`px-3 py-1.5 text-xs font-bold border-b-2 transition-colors cursor-pointer ${
                            importActiveViewTab === 'duplicates'
                              ? 'border-amber-500 text-amber-600 dark:text-amber-400'
                              : 'border-transparent text-gray-500 hover:text-gray-800 dark:hover:text-white'
                          }`}
                        >
                          Duplicates ({importValidation.duplicates?.length || 0})
                        </button>

                        <button
                          type="button"
                          onClick={() => setImportActiveViewTab('errors')}
                          className={`px-3 py-1.5 text-xs font-bold border-b-2 transition-colors cursor-pointer ${
                            importActiveViewTab === 'errors'
                              ? 'border-red-500 text-red-600 dark:text-red-400'
                              : 'border-transparent text-gray-500 hover:text-gray-800 dark:hover:text-white'
                          }`}
                        >
                          Errors ({importValidation.errors?.length || 0})
                        </button>
                      </div>

                      {(importValidation.duplicates?.length > 0 || importValidation.errors?.length > 0) && (
                        <button
                          type="button"
                          onClick={downloadErrorReport}
                          className="text-[11px] font-bold text-gray-600 dark:text-gray-300 hover:text-[#138601] inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Download className="w-3 h-3" />
                          <span>Export Report (.csv)</span>
                        </button>
                      )}
                    </div>

                    {/* Tab 1: Valid Ready Table Preview */}
                    {importActiveViewTab === 'valid' && (
                      <div className="border border-gray-200 dark:border-white/10 rounded-[var(--radius-control)] overflow-x-auto max-h-56">
                        <table className="w-full text-left text-xs">
                          <thead className="bg-gray-50 dark:bg-black/30 text-[10px] uppercase font-bold text-gray-500 sticky top-0">
                            <tr>
                              <th className="py-2 px-3">Row</th>
                              <th className="py-2 px-3">Reg. Number</th>
                              <th className="py-2 px-3">Full Legal Name</th>
                              <th className="py-2 px-3">Level</th>
                              <th className="py-2 px-3">Official Email</th>
                              <th className="py-2 px-3">Status</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-gray-100 dark:divide-white/5">
                            {importValidation.validRecords?.slice(0, 15).map((s, idx) => (
                              <tr key={idx} className="hover:bg-gray-50/50 dark:hover:bg-white/5">
                                <td className="py-1.5 px-3 font-mono text-gray-400 text-[11px]">{s.csv_row_number}</td>
                                <td className="py-1.5 px-3 font-mono font-bold text-gray-900 dark:text-white">{s.registration_number}</td>
                                <td className="py-1.5 px-3 font-semibold text-gray-800 dark:text-gray-200">{s.full_name}</td>
                                <td className="py-1.5 px-3 text-[#138601] dark:text-[#4bd043] font-bold">{s.level}</td>
                                <td className="py-1.5 px-3 text-gray-600 dark:text-gray-400 font-mono text-[11px]">
                                  {s.email ? s.email : <span className="text-gray-400 italic">None (Optional)</span>}
                                </td>
                                <td className="py-1.5 px-3">
                                  <span className={`px-1.5 py-0.5 rounded-[var(--radius-control)] text-[10px] font-bold uppercase ${
                                    s.is_existing ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300' : 'bg-green-100 text-green-800 dark:bg-green-950/40 dark:text-green-300'
                                  }`}>
                                    {s.is_existing ? 'Update' : 'New'}
                                  </span>
                                </td>
                              </tr>
                            ))}
                            {importValidation.validRecords?.length > 15 && (
                              <tr>
                                <td colSpan="6" className="py-2 text-center text-[11px] text-gray-400 bg-gray-50/40 dark:bg-black/20 italic">
                                  ...and {importValidation.validRecords.length - 15} more ready records
                                </td>
                              </tr>
                            )}
                            {importValidation.validRecords?.length === 0 && (
                              <tr>
                                <td colSpan="6" className="py-4 text-center text-xs text-gray-400 italic">
                                  No valid student records ready to commit. Please check format errors or adjust column mappings.
                                </td>
                              </tr>
                            )}
                          </tbody>
                        </table>
                      </div>
                    )}

                    {/* Tab 2: Duplicates List */}
                    {importActiveViewTab === 'duplicates' && (
                      <div className="space-y-1.5 max-h-56 overflow-y-auto">
                        {importValidation.duplicates?.length > 0 ? (
                          importValidation.duplicates.map((d, i) => (
                            <div key={i} className="p-2.5 rounded bg-amber-50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800/40 text-xs flex items-center justify-between">
                              <div>
                                <span className="font-mono font-bold text-amber-950 dark:text-amber-200">
                                  Row {d.row}: {d.regNo}
                                </span>
                                {d.fullName && <span className="text-gray-600 dark:text-gray-300 ml-1.5">({d.fullName})</span>}
                                <p className="text-[11px] text-amber-800 dark:text-amber-300 mt-0.5">{d.reason}</p>
                              </div>
                              <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-amber-200/60 dark:bg-amber-900/60 text-amber-900 dark:text-amber-200">
                                Duplicate
                              </span>
                            </div>
                          ))
                        ) : (
                          <p className="text-xs text-gray-400 text-center py-4 italic">No duplicates detected.</p>
                        )}
                      </div>
                    )}

                    {/* Tab 3: Format Errors List */}
                    {importActiveViewTab === 'errors' && (
                      <div className="space-y-1.5 max-h-56 overflow-y-auto">
                        {importValidation.errors?.length > 0 ? (
                          importValidation.errors.map((err, i) => (
                            <div key={i} className="p-2.5 rounded bg-red-50 dark:bg-red-950/20 border border-red-200 dark:border-red-800/40 text-xs flex items-center justify-between">
                              <div>
                                <span className="font-mono font-bold text-red-950 dark:text-red-200">
                                  Row {err.row} {err.regNo ? `(${err.regNo})` : ''}
                                </span>
                                <p className="text-[11px] text-red-800 dark:text-red-300 mt-0.5">
                                  {err.message}
                                </p>
                              </div>
                              <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-red-200/60 dark:bg-red-900/60 text-red-900 dark:text-red-200">
                                {err.field || 'Error'}
                              </span>
                            </div>
                          ))
                        ) : (
                          <p className="text-xs text-gray-400 text-center py-4 italic">No row formatting errors detected.</p>
                        )}
                      </div>
                    )}

                  </div>
                )}

              </div>

              {/* Action Buttons Footer */}
              <div className="pt-3 flex items-center justify-between gap-2 border-t border-gray-100 dark:border-[#138601]/20 shrink-0">
                <span className="text-xs text-gray-500 font-mono">
                  {importProgressStatus || (parsedImportData.length ? `${parsedImportData.length} records ready` : 'No file selected')}
                </span>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setIsImportModalOpen(false);
                      setImportValidation(null);
                      setParsedImportData([]);
                      setImportFileName('');
                      setRawCsvText('');
                      setCustomColumnMappings(null);
                    }}
                    className="px-4 py-2 rounded-[var(--radius-button)] bg-gray-100 dark:bg-white/10 hover:bg-gray-200 text-gray-700 dark:text-gray-300 text-xs font-semibold cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={isImporting || !parsedImportData.length}
                    onClick={handleExecuteImport}
                    className="px-5 py-2 rounded-[var(--radius-button)] text-white bg-[#138601] hover:bg-[#0f6c01] text-xs font-bold disabled:opacity-50 inline-flex items-center gap-2 cursor-pointer shadow-xs"
                  >
                    {isImporting ? (
                      <>
                        <Loader className="w-3.5 h-3.5 animate-spin" />
                        <span>{importProgressStatus || 'Importing Records...'}</span>
                      </>
                    ) : (
                      <span>Commit & Import {parsedImportData.length} Students</span>
                    )}
                  </button>
                </div>
              </div>

            </div>
          </div>
        )}

        {/* =========================================================================
            MODAL 2: ENROLL INDIVIDUAL STUDENT INTO VERIFIED ROSTER
            ========================================================================= */}
        {isAddRosterModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
            <div className="max-w-md w-full p-6 rounded-[var(--radius-card)] bg-white dark:bg-[#083002] border border-gray-200 dark:border-[#138601]/30 shadow-2xl space-y-4">
              <h2 className="text-base font-bold text-gray-900 dark:text-white">
                Add Student to Verified Department Roster
              </h2>
              <form onSubmit={handleAddRosterSubmit} className="space-y-3 text-xs">
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-gray-700 dark:text-green-200 font-semibold mb-1">Surname (Last Name) *</label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Okafor"
                      value={newRosterStudent.surname}
                      onChange={(e) => {
                        const val = e.target.value;
                        const full = [val, newRosterStudent.firstName, newRosterStudent.middleName].filter(Boolean).map(s => s.trim()).join(' ');
                        setNewRosterStudent({ ...newRosterStudent, surname: val, fullName: full });
                      }}
                      className="w-full px-3 py-2 rounded border border-gray-300 dark:border-[#138601]/40 bg-white dark:bg-[#041801] text-gray-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-gray-700 dark:text-green-200 font-semibold mb-1">First Name *</label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Chukwudi"
                      value={newRosterStudent.firstName}
                      onChange={(e) => {
                        const val = e.target.value;
                        const full = [newRosterStudent.surname, val, newRosterStudent.middleName].filter(Boolean).map(s => s.trim()).join(' ');
                        setNewRosterStudent({ ...newRosterStudent, firstName: val, fullName: full });
                      }}
                      className="w-full px-3 py-2 rounded border border-gray-300 dark:border-[#138601]/40 bg-white dark:bg-[#041801] text-gray-900 dark:text-white"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-gray-700 dark:text-green-200 font-semibold mb-1">Middle Name (Optional)</label>
                    <input
                      type="text"
                      placeholder="e.g. Chukwuemeka"
                      value={newRosterStudent.middleName}
                      onChange={(e) => {
                        const val = e.target.value;
                        const full = [newRosterStudent.surname, newRosterStudent.firstName, val].filter(Boolean).map(s => s.trim()).join(' ');
                        setNewRosterStudent({ ...newRosterStudent, middleName: val, fullName: full });
                      }}
                      className="w-full px-3 py-2 rounded border border-gray-300 dark:border-[#138601]/40 bg-white dark:bg-[#041801] text-gray-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-gray-700 dark:text-green-200 font-semibold mb-1">Auto Full Legal Name</label>
                    <input
                      type="text"
                      readOnly
                      placeholder="Surname Firstname Middlename"
                      value={newRosterStudent.fullName}
                      className="w-full px-3 py-2 rounded border border-gray-200 dark:border-[#138601]/20 bg-gray-100 dark:bg-[#083002]/50 text-gray-700 dark:text-green-200 cursor-not-allowed font-medium"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-gray-700 dark:text-green-200 font-semibold mb-1">Registration Number *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. 20241400001"
                    value={newRosterStudent.matricNumber}
                    onChange={(e) => setNewRosterStudent({ ...newRosterStudent, matricNumber: e.target.value })}
                    className="w-full px-3 py-2 rounded border border-gray-300 dark:border-[#138601]/40 bg-white dark:bg-[#041801] text-gray-900 dark:text-white font-mono"
                  />
                </div>

                {/* Auto level detection preview */}
                {newStudentAcademic && (
                  <div className={`p-2.5 rounded border text-[11px] ${
                    newStudentAcademic.valid ? 'bg-green-50 dark:bg-[#041801] border-green-200 dark:border-[#138601]/40 text-green-900 dark:text-green-300' : 'bg-red-50 text-red-700'
                  }`}>
                    {newStudentAcademic.valid ? (
                      <div>
                        Admission: <strong>{newStudentAcademic.admissionYear}</strong> • Level: <strong>{newStudentAcademic.levelString}</strong> • Graduation: <strong>{newStudentAcademic.gradYear}</strong>
                      </div>
                    ) : (
                      <span>{newStudentAcademic.error}</span>
                    )}
                  </div>
                )}

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-gray-700 dark:text-green-200 font-semibold mb-1">Email (Optional)</label>
                    <input
                      type="email"
                      placeholder="student@futo.edu.ng (optional)"
                      value={newRosterStudent.email}
                      onChange={(e) => setNewRosterStudent({ ...newRosterStudent, email: e.target.value })}
                      className="w-full px-3 py-2 rounded border border-gray-300 dark:border-[#138601]/40 bg-white dark:bg-[#041801] text-gray-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-gray-700 dark:text-green-200 font-semibold mb-1">Academic Level</label>
                    <select
                      value={newRosterStudent.level || (newStudentAcademic?.levelString || '100 Level')}
                      onChange={(e) => setNewRosterStudent({ ...newRosterStudent, level: e.target.value })}
                      className="w-full px-3 py-2 rounded border border-gray-300 dark:border-[#138601]/40 bg-white dark:bg-[#041801] text-gray-900 dark:text-white"
                    >
                      <option value="100 Level">100 Level</option>
                      <option value="200 Level">200 Level</option>
                      <option value="300 Level">300 Level</option>
                      <option value="400 Level">400 Level</option>
                      <option value="500 Level">500 Level</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-gray-700 dark:text-green-200 font-semibold mb-1">Phone Number (Optional)</label>
                    <input
                      type="tel"
                      placeholder="08012345678"
                      value={newRosterStudent.phone}
                      onChange={(e) => setNewRosterStudent({ ...newRosterStudent, phone: e.target.value })}
                      className="w-full px-3 py-2 rounded border border-gray-300 dark:border-[#138601]/40 bg-white dark:bg-[#041801] text-gray-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-gray-700 dark:text-green-200 font-semibold mb-1">Department</label>
                    <select
                      value={newRosterStudent.department}
                      onChange={(e) => setNewRosterStudent({ ...newRosterStudent, department: e.target.value })}
                      className="w-full px-3 py-2 rounded border border-gray-300 dark:border-[#138601]/40 bg-white dark:bg-[#041801] text-gray-900 dark:text-white"
                    >
                      <option value="Computer Science">Computer Science</option>
                      <option value="Software Engineering">Software Engineering</option>
                      <option value="Cyber Security">Cyber Security</option>
                      <option value="Information Technology">Information Technology</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-gray-700 dark:text-green-200 font-semibold mb-1">Programme Duration</label>
                  <select
                    value={newRosterStudent.programmeDuration}
                    onChange={(e) => setNewRosterStudent({ ...newRosterStudent, programmeDuration: parseInt(e.target.value, 10) })}
                    className="w-full px-3 py-2 rounded border border-gray-300 dark:border-[#138601]/40 bg-white dark:bg-[#041801] text-gray-900 dark:text-white"
                  >
                    <option value={4}>4 Years</option>
                    <option value={5}>5 Years (B.Tech Computer Science)</option>
                    <option value={6}>6 Years</option>
                  </select>
                </div>

                <div className="pt-3 flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setIsAddRosterModalOpen(false)}
                    className="px-4 py-2 rounded bg-gray-100 dark:bg-[#041801] text-gray-700 dark:text-gray-300 font-semibold"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSavingRoster}
                    className="px-5 py-2 rounded text-white bg-[#138601] hover:bg-[#0f6c01] font-semibold cursor-pointer inline-flex items-center gap-1.5 disabled:opacity-50"
                  >
                    {isSavingRoster ? <Loader className="w-3.5 h-3.5 animate-spin" /> : null}
                    <span>{isSavingRoster ? 'Adding...' : 'Add Student to Registry'}</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* =========================================================================
            MODAL 3: EDIT STUDENT ACCOUNT
            ========================================================================= */}
        {isEditModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
            <div className="max-w-md w-full p-6 rounded-[var(--radius-card)] bg-white dark:bg-[#083002] border border-gray-200 dark:border-[#138601]/30 shadow-2xl space-y-4">
              <h2 className="text-base font-bold text-gray-900 dark:text-white">Edit Student Account</h2>
              <form 
                onSubmit={async (e) => {
                  e.preventDefault();
                  try {
                    setIsSavingEdit(true);
                    const res = await adminUpdateStudent(editStudentData.id, editStudentData);
                    if (res.error) showNotification(res.error.message, 'error');
                    else {
                      showNotification('Student records updated.');
                      setIsEditModalOpen(false);
                      loadData();
                    }
                  } finally {
                    setIsSavingEdit(false);
                  }
                }} 
                className="space-y-3 text-xs"
              >
                <div>
                  <label className="block text-gray-700 dark:text-green-200 font-semibold mb-1">Full Legal Name</label>
                  <input
                    type="text"
                    value={editStudentData.full_name || ''}
                    onChange={(e) => setEditStudentData({ ...editStudentData, full_name: e.target.value })}
                    className="w-full px-3 py-2 rounded border border-gray-300 dark:border-[#138601]/40 bg-white dark:bg-[#041801] text-gray-900 dark:text-white"
                  />
                </div>

                <div>
                  <label className="block text-gray-700 dark:text-green-200 font-semibold mb-1">Registration Number</label>
                  <input
                    type="text"
                    value={editStudentData.registration_number || ''}
                    onChange={(e) => setEditStudentData({ ...editStudentData, registration_number: e.target.value })}
                    className="w-full px-3 py-2 rounded border border-gray-300 dark:border-[#138601]/40 bg-white dark:bg-[#041801] text-gray-900 dark:text-white font-mono"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-gray-700 dark:text-green-200 font-semibold mb-1">Programme Duration</label>
                    <select
                      value={editStudentData.programme_duration || 5}
                      onChange={(e) => setEditStudentData({ ...editStudentData, programme_duration: parseInt(e.target.value, 10) })}
                      className="w-full px-3 py-2 rounded border border-gray-300 dark:border-[#138601]/40 bg-white dark:bg-[#041801] text-gray-900 dark:text-white"
                    >
                      <option value={4}>4 Years</option>
                      <option value={5}>5 Years</option>
                      <option value={6}>6 Years</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-gray-700 dark:text-green-200 font-semibold mb-1">Programme</label>
                    <input
                      type="text"
                      value={editStudentData.programme || ''}
                      onChange={(e) => setEditStudentData({ ...editStudentData, programme: e.target.value })}
                      className="w-full px-3 py-2 rounded border border-gray-300 dark:border-[#138601]/40 bg-white dark:bg-[#041801] text-gray-900 dark:text-white"
                    />
                  </div>
                </div>

                <div className="pt-3 flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setIsEditModalOpen(false)}
                    className="px-4 py-2 rounded bg-gray-100 dark:bg-[#041801] text-gray-700 dark:text-gray-300 font-semibold"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSavingEdit}
                    className="px-5 py-2 rounded text-white bg-[#138601] hover:bg-[#0f6c01] font-semibold cursor-pointer inline-flex items-center gap-1.5 disabled:opacity-50"
                  >
                    {isSavingEdit ? <Loader className="w-3.5 h-3.5 animate-spin" /> : null}
                    <span>{isSavingEdit ? 'Saving...' : 'Save Changes'}</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* =========================================================================
            MODAL 4: RESET PASSWORD
            ========================================================================= */}
        {isResetPasswordModalOpen && selectedStudent && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
            <div className="max-w-sm w-full p-6 rounded-[var(--radius-card)] bg-white dark:bg-[#083002] border border-gray-200 dark:border-[#138601]/30 shadow-2xl space-y-4">
              <h2 className="text-base font-bold text-gray-900 dark:text-white">Reset Account Password</h2>
              <p className="text-xs text-gray-600 dark:text-green-100/80">
                Enter a temporary password for <strong>{selectedStudent.full_name}</strong> ({selectedStudent.registration_number}).
              </p>
              <form onSubmit={handleResetPassword} className="space-y-3 text-xs">
                <div>
                  <label className="block text-gray-700 dark:text-green-200 font-semibold mb-1">New Password</label>
                  <input
                    type="text"
                    required
                    value={newPasswordInput}
                    onChange={(e) => setNewPasswordInput(e.target.value)}
                    placeholder="Enter temporary password"
                    className="w-full px-3 py-2 rounded border border-gray-300 dark:border-[#138601]/40 bg-white dark:bg-[#041801] text-gray-900 dark:text-white"
                  />
                </div>

                <div className="pt-2 flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setIsResetPasswordModalOpen(false)}
                    className="px-4 py-2 rounded bg-gray-100 dark:bg-[#041801] text-gray-700 dark:text-gray-300 font-semibold"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 rounded text-white bg-[#138601] hover:bg-[#0f6c01] font-semibold cursor-pointer"
                  >
                    Update Password
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* =========================================================================
            MODAL 5: STUDENT PREVIEW
            ========================================================================= */}
        {selectedStudent && !isResetPasswordModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
            <div className="max-w-md w-full p-6 rounded-[var(--radius-card)] bg-white dark:bg-[#083002] border border-gray-200 dark:border-[#138601]/30 shadow-2xl space-y-4">
              <div className="flex items-center justify-between border-b border-gray-100 dark:border-[#138601]/20 pb-3">
                <h2 className="text-base font-bold text-gray-900 dark:text-white">
                  Student Record: {selectedStudent.full_name}
                </h2>
                <button
                  onClick={() => setSelectedStudent(null)}
                  className="text-gray-400 hover:text-gray-600 dark:hover:text-white text-sm"
                >
                  ✕
                </button>
              </div>

              <div className="space-y-2 text-xs">
                <div className="flex justify-between py-1 border-b border-gray-100 dark:border-[#138601]/10">
                  <span className="text-gray-500">Reg. Number:</span>
                  <span className="font-mono font-bold text-gray-900 dark:text-white">{selectedStudent.registration_number}</span>
                </div>
                <div className="flex justify-between py-1 border-b border-gray-100 dark:border-[#138601]/10">
                  <span className="text-gray-500">Admission Year:</span>
                  <span className="font-bold text-[#138601] dark:text-[#4bd043]">{selectedStudent.admission_year}</span>
                </div>
                <div className="flex justify-between py-1 border-b border-gray-100 dark:border-[#138601]/10">
                  <span className="text-gray-500">Current Academic Level:</span>
                  <span className="font-bold text-[#138601] dark:text-[#4bd043]">{selectedStudent.current_level || selectedStudent.level}</span>
                </div>
                <div className="flex justify-between py-1 border-b border-gray-100 dark:border-[#138601]/10">
                  <span className="text-gray-500">Programme:</span>
                  <span className="font-semibold text-gray-900 dark:text-white">{selectedStudent.programme}</span>
                </div>
                <div className="flex justify-between py-1 border-b border-gray-100 dark:border-[#138601]/10">
                  <span className="text-gray-500">Official Email:</span>
                  <span className="font-semibold text-gray-900 dark:text-white">{selectedStudent.email}</span>
                </div>
                <div className="flex justify-between py-1 border-b border-gray-100 dark:border-[#138601]/10">
                  <span className="text-gray-500">Status:</span>
                  <span className={selectedStudent.is_active !== false && selectedStudent.status !== 'suspended' ? 'text-green-600 font-bold' : 'text-red-600 font-bold'}>
                    {selectedStudent.is_active !== false && selectedStudent.status !== 'suspended' ? 'Active Enrolled' : 'Deactivated'}
                  </span>
                </div>
              </div>

              <div className="pt-2 flex justify-end">
                <button
                  onClick={() => setSelectedStudent(null)}
                  className="px-4 py-2 rounded text-xs font-semibold bg-gray-100 dark:bg-[#041801] text-gray-800 dark:text-white cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        )}

        {/* =========================================================================
            MODAL 6: PERMANENT USER DELETION FROM DATABASE
            ========================================================================= */}
        {isDeleteModalOpen && studentToDelete && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-in fade-in duration-150">
            <div className="max-w-md w-full p-6 rounded-2xl bg-white dark:bg-[#072802] border border-red-200 dark:border-red-900/60 shadow-2xl space-y-4">
              <div className="flex items-start gap-3.5">
                <div className="p-3 rounded-xl bg-red-100 dark:bg-red-950/80 text-red-600 dark:text-red-400 shrink-0">
                  <Trash2 className="w-6 h-6" />
                </div>
                <div className="space-y-1">
                  <h3 className="text-base font-bold text-gray-900 dark:text-white">
                    Permanently Delete User from Database?
                  </h3>
                  <p className="text-xs text-gray-500 dark:text-green-200/70">
                    This action completely purges this user record from Supabase.
                  </p>
                </div>
              </div>

              {/* Target Student Details Card */}
              <div className="p-3.5 rounded-xl bg-gray-50 dark:bg-[#041801] border border-gray-200 dark:border-[#138601]/20 space-y-1.5 text-xs">
                <div className="flex justify-between">
                  <span className="text-gray-500 dark:text-green-200/60 font-medium">Student Name:</span>
                  <span className="font-bold text-gray-900 dark:text-white">{studentToDelete.full_name || studentToDelete.name || 'Student'}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-500 dark:text-green-200/60 font-medium">Reg Number:</span>
                  <span className="font-mono font-bold text-gray-900 dark:text-white">{studentToDelete.registration_number || studentToDelete.matric || studentToDelete.matric_number || 'N/A'}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-500 dark:text-green-200/60 font-medium">Official Email:</span>
                  <span className="text-gray-800 dark:text-gray-200 truncate max-w-[220px]">{studentToDelete.email || 'N/A'}</span>
                </div>
              </div>

              {/* Crucial Revoke vs Delete Explanatory Box */}
              <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/50 text-[11px] text-amber-900 dark:text-amber-200 space-y-1.5">
                <div className="font-bold flex items-center gap-1.5 text-amber-800 dark:text-amber-300">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>Important: Revoke vs. Delete</span>
                </div>
                <p className="leading-relaxed">
                  • <strong>Revoke (Reset):</strong> Only unlinks portal credentials. The student remains in the verified database and can register again at <code>/register</code>.
                </p>
                <p className="leading-relaxed">
                  • <strong>Delete:</strong> Completely expunges the student from the database (both <code>profiles</code> and <code>verified_students</code> tables). The user will no longer exist in the system at all.
                </p>
              </div>

              {/* Modal Actions */}
              <div className="pt-2 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  disabled={isDeleting}
                  onClick={() => {
                    setIsDeleteModalOpen(false);
                    setStudentToDelete(null);
                  }}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-gray-700 dark:text-gray-300 bg-gray-100 hover:bg-gray-200 dark:bg-[#041801] dark:hover:bg-[#062402] transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={isDeleting}
                  onClick={handleConfirmDeleteUser}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-white bg-red-600 hover:bg-red-700 active:scale-95 transition-all flex items-center gap-1.5 shadow-sm cursor-pointer disabled:opacity-50"
                >
                  {isDeleting ? (
                    <>
                      <Loader className="w-3.5 h-3.5 animate-spin" />
                      <span>Deleting from Database...</span>
                    </>
                  ) : (
                    <>
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete from Database</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        )}

      </div>
    </PortalAdminLayout>
  );
};

export default AdminStudents;
