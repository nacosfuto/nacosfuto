import React, { useState, useEffect, useRef } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { modalBackdropVariants, modalDialogVariants } from '@nacos/animations';
import {
  LayoutDashboard,
  GraduationCap,
  CreditCard,
  BookOpen,
  User,
  Users,
  CirclePower,
  Menu,
  X,
  ChevronRight,
  ChevronDown,
  ShieldCheck,
  Globe,
  Image as ImageIcon,
  Sun,
  Moon,
  Bell,
  Settings,
  Lock,
  KeyRound,
  Eye,
  EyeOff,
  CheckCircle2,
  AlertCircle,
  Calendar
} from 'lucide-react';
import { useTheme } from '../context/ThemeContext';
import { hashPassword, isLocalEnvironment, enrichStudentProfile } from '@nacos/supabase/auth';
import { supabase, fetchNotices, fetchActivePopupNotice, clearStudentDataCache, initRealtimeMirrorSync } from '@nacos/supabase';
import { calculateAcademicProgression, onAcademicSessionChange } from '@nacos/config/academic';
import { getAppUrls } from '@nacos/config/urls';
import NoticeModal from './NoticeModal';
import logoDark from '../assets/full-logo-dark.png';
import logoLight from '../assets/full-logo-light.png';

const PortalLayout = ({ children }) => {
  const location = useLocation();
  const navigate = useNavigate();
  const { theme, toggleTheme } = useTheme();
  
  // Navigation sidebar state (desktop: collapsed icon rail vs expanded sidebar; mobile: off-canvas drawer)
  const [sidebarOpen, setSidebarOpen] = useState(false);

  // Close mobile sidebar drawer on route navigation (keep desktop state intact)
  useEffect(() => {
    if (typeof window !== 'undefined' && window.innerWidth < 768) {
      setSidebarOpen(false);
    }
  }, [location.pathname]);

  // Close mobile sidebar drawer on Escape key
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && sidebarOpen && typeof window !== 'undefined' && window.innerWidth < 768) {
        setSidebarOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [sidebarOpen]);

  const [user, setUser] = useState(() => {
    if (typeof window !== 'undefined') {
      const stored = localStorage.getItem('nacos_user');
      if (stored) {
        try {
          return JSON.parse(stored);
        } catch { /* ignore */ }
      }
    }
    return {};
  });

  useEffect(() => {
    initRealtimeMirrorSync();
    const handleUserUpdate = () => {
      const stored = localStorage.getItem('nacos_user');
      if (stored) {
        try {
          const parsed = JSON.parse(stored);
          const enriched = enrichStudentProfile(parsed) || parsed;
          setUser(enriched);
        } catch (e) {
          console.error(e);
        }
      }
    };

    handleUserUpdate();
    window.addEventListener('storage', handleUserUpdate);
    window.addEventListener('nacos_user_updated', handleUserUpdate);
    const unsubSession = onAcademicSessionChange(() => handleUserUpdate());
    return () => {
      window.removeEventListener('storage', handleUserUpdate);
      window.removeEventListener('nacos_user_updated', handleUserUpdate);
      if (unsubSession) unsubSession();
    };
  }, []);

  // Dropdown & Modal states
  const [profileDropdownOpen, setProfileDropdownOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [activePopupNotice, setActivePopupNotice] = useState(null);
  const [portalNotices, setPortalNotices] = useState([]);
  const [isLoadingNotices, setIsLoadingNotices] = useState(false);

  // Auto-check and trigger urgent pop-up notice for student on login / session mount,
  // and synchronize live portal notifications for notification bell
  useEffect(() => {
    let isMounted = true;
    const syncNotices = async () => {
      try {
        setIsLoadingNotices(true);
        const prog = calculateAcademicProgression(user);
        const studentLevel = prog.valid ? prog.levelString : (user?.level || user?.currentLevel || user?.current_level);
        
        // 1. Fetch active urgent popup notice for this student
        const popup = await fetchActivePopupNotice({ level: studentLevel });
        if (isMounted) {
          setActivePopupNotice(popup);
        }

        // 2. Fetch all active notices for notification bell
        const { data: allNotices } = await fetchNotices({ level: studentLevel, activeOnly: true });
        if (isMounted) {
          setPortalNotices(Array.isArray(allNotices) ? allNotices : []);
        }
      } catch (err) {
        console.warn('Portal notices sync error:', err);
      } finally {
        if (isMounted) setIsLoadingNotices(false);
      }
    };
    syncNotices();

    const handleNoticeUpdate = () => syncNotices();
    window.addEventListener('nacos_notices_updated', handleNoticeUpdate);

    let channel = null;
    if (supabase) {
      channel = supabase
        .channel('portal-notices-live-sync')
        .on('postgres_changes', { event: '*', schema: 'public', table: 'announcements' }, () => {
          syncNotices();
        })
        .subscribe();
    }

    return () => {
      isMounted = false;
      window.removeEventListener('nacos_notices_updated', handleNoticeUpdate);
      if (channel && supabase) {
        supabase.removeChannel(channel);
      }
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.level, user?.id, user?.current_level, user?.currentLevel]);

  // Password change state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [passwordError, setPasswordError] = useState('');
  const [passwordSuccess, setPasswordSuccess] = useState('');
  const [isChangingPassword, setIsChangingPassword] = useState(false);

  const profileRef = useRef(null);
  const notifRef = useRef(null);



  // Close dropdowns on click outside
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (profileRef.current && !profileRef.current.contains(e.target)) {
        setProfileDropdownOpen(false);
      }
      if (notifRef.current && !notifRef.current.contains(e.target)) {
        setNotificationsOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // 1-Hour Inactivity Watchdog & Auto-Logout
  useEffect(() => {
    const ONE_HOUR_MS = 60 * 60 * 1000;
    const now = Date.now();

    // Check on initial page load / route change
    const storedUser = localStorage.getItem('nacos_user');
    if (!storedUser) {
      navigate('/login');
      return;
    }

    const lastActivity = parseInt(localStorage.getItem('nacos_last_activity') || '0', 10);
    if (lastActivity && (now - lastActivity >= ONE_HOUR_MS)) {
      // Inactivity exceeded 1 hour! Log out immediately!
      localStorage.removeItem('nacos_user');
      localStorage.removeItem('nacos_last_activity');
      window.dispatchEvent(new Event('nacos_user_logged_out'));
      navigate('/login?reason=inactivity', { replace: true });
      return;
    }

    // Session is valid: initialize/refresh activity timestamp
    localStorage.setItem('nacos_last_activity', now.toString());

    let lastRecorded = now;
    // Record user activity (throttled to once every 10 seconds)
    const recordActivity = () => {
      const current = Date.now();
      if (current - lastRecorded > 10000) {
        lastRecorded = current;
        localStorage.setItem('nacos_last_activity', current.toString());
      }
    };

    // Check periodically if inactivity has exceeded 1 hour
    const checkInactivity = () => {
      const u = localStorage.getItem('nacos_user');
      if (!u) return;

      const act = parseInt(localStorage.getItem('nacos_last_activity') || '0', 10);
      if (act && (Date.now() - act >= ONE_HOUR_MS)) {
        localStorage.removeItem('nacos_user');
        localStorage.removeItem('nacos_last_activity');
        clearStudentDataCache();
        window.dispatchEvent(new Event('nacos_user_logged_out'));
        navigate('/login?reason=inactivity', { replace: true });
      }
    };

    const intervalId = setInterval(checkInactivity, 15000);
    const events = ['mousedown', 'mousemove', 'keydown', 'scroll', 'touchstart'];
    events.forEach(ev => window.addEventListener(ev, recordActivity, { passive: true }));

    return () => {
      clearInterval(intervalId);
      events.forEach(ev => window.removeEventListener(ev, recordActivity));
    };
  }, [navigate]);

  const handleLogout = () => {
    localStorage.removeItem('nacos_user');
    localStorage.removeItem('nacos_last_activity');
    clearStudentDataCache();
    window.dispatchEvent(new Event('nacos_user_logged_out'));
    navigate('/login');
  };

  const handlePasswordChange = async (e) => {
    e.preventDefault();
    setPasswordError('');
    setPasswordSuccess('');

    if (!currentPassword) {
      setPasswordError('Please enter your current password.');
      return;
    }
    if (!newPassword || newPassword.length < 6) {
      setPasswordError('New password must be at least 6 characters long.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError('New passwords do not match.');
      return;
    }

    setIsChangingPassword(true);
    try {
      const studentsRaw = localStorage.getItem('nacos_students_db');
      const regNo = (user.regNo || user.matric || user.registration_number || '').toUpperCase();
      let students = [];
      if (studentsRaw) {
        try {
          students = JSON.parse(studentsRaw);
        } catch { /* ignore */ }
      }

      const studentIdx = students.findIndex(s =>
        (s.registration_number && s.registration_number.toUpperCase() === regNo) ||
        (s.matric && s.matric.toUpperCase() === regNo)
      );

      const currentHash = await hashPassword(currentPassword);
      const isLocal = isLocalEnvironment();
      const isDefault = isLocal && (currentPassword === 'password' || currentPassword === 'admin123');

      // Verify current password against active session or local storage
      const existingHash = user.password_hash || (studentIdx >= 0 ? students[studentIdx].password_hash : null);
      if (existingHash && existingHash !== currentHash && !isDefault) {
        setPasswordError('Current password is incorrect.');
        setIsChangingPassword(false);
        return;
      }

      const newHash = await hashPassword(newPassword);

      // 1. Update remote Supabase profile if available
      try {
        if (supabase && (regNo || user.id)) {
          const query = user.id
            ? supabase.from('profiles').update({ password_hash: newHash, updated_at: new Date().toISOString() }).eq('id', user.id)
            : supabase.from('profiles').update({ password_hash: newHash, updated_at: new Date().toISOString() }).eq('registration_number', regNo);
          await query;
        }
      } catch (dbErr) {
        console.warn('Could not sync password update to Supabase:', dbErr);
      }

      // 2. Update local storage cache
      if (studentIdx >= 0) {
        students[studentIdx].password_hash = newHash;
        students[studentIdx].updated_at = new Date().toISOString();
        localStorage.setItem('nacos_students_db', JSON.stringify(students));
      }

      // Update active user session
      const updatedUser = {
        ...user,
        password_hash: newHash
      };
      localStorage.setItem('nacos_user', JSON.stringify(updatedUser));
      setUser(updatedUser);

      setPasswordSuccess('Password updated successfully!');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setTimeout(() => {
        setIsSettingsOpen(false);
        setPasswordSuccess('');
      }, 1500);
    } catch {
      setPasswordError('Failed to change password. Please try again.');
    } finally {
      setIsChangingPassword(false);
    }
  };

  const navItems = [
    { label: 'Dashboard Overview', path: '/dashboard', icon: LayoutDashboard },
    { label: 'Dues & Clearance', path: '/dues', icon: CreditCard },
    { label: 'ID Card Application', path: '/id-card', icon: ShieldCheck },
    { label: 'Registered Courses', path: '/courses', icon: BookOpen },
    { label: 'My Academic Results', path: '/results', icon: GraduationCap },
    { label: 'Events & Summits', path: '/events', icon: Calendar },
    { label: 'Notices & Bulletin', path: '/notices', icon: Bell },
    { label: 'Student Profile', path: '/profile', icon: User }
  ];

  const isItemActive = (path) => {
    if (path === '/courses') {
      return (
        location.pathname === '/courses' ||
        location.pathname.startsWith('/courses/') ||
        location.pathname === '/resources' ||
        location.pathname.startsWith('/resources/') ||
        location.pathname === '/resource-hub'
      );
    }
    if (path === '/notices') {
      return (
        location.pathname === '/notices' ||
        location.pathname.startsWith('/notices/') ||
        location.pathname === '/bulletin'
      );
    }
    if (path === '/id-card') {
      return (
        location.pathname === '/id-card' ||
        location.pathname.startsWith('/id-card/') ||
        location.pathname === '/id/view'
      );
    }
    return location.pathname === path || location.pathname.startsWith(`${path}/`);
  };

  const isDark = theme === 'dark';

  const rawName = (user.fullName || user.full_name || user.name || `${user.firstName || ''} ${user.lastName || ''}`).trim();
  const displayName = rawName.toLowerCase().includes('president') ? 'Emmanuel Irechukwu' : (rawName || 'Student Profile');
  const displayMatric = user.registration_number || user.matric_number || user.matric || user.studentId || user.regNo || 'Not Set';
  
  const rawAvatarUrl = user.profile_photo_url || user.avatar_url || user.passport_url || user.photo_url || user.avatar;
  let cleanAvatarUrl = '';
  if (typeof rawAvatarUrl === 'string') {
    cleanAvatarUrl = rawAvatarUrl.trim();
  } else if (rawAvatarUrl && typeof rawAvatarUrl === 'object') {
    cleanAvatarUrl = rawAvatarUrl.secure_url || rawAvatarUrl.url || rawAvatarUrl.src || '';
  }

  const avatarUrl = cleanAvatarUrl
    ? (cleanAvatarUrl.startsWith('data:') || cleanAvatarUrl.startsWith('blob:')
        ? cleanAvatarUrl
        : `${cleanAvatarUrl}${cleanAvatarUrl.includes('?') ? '&' : '?'}v=${encodeURIComponent(String(user.photo_updated_at || user.updated_at || '1'))}`)
    : null;
  const displayInitials = displayName
    .split(/\s+/)
    .map(w => w ? w[0] : '')
    .filter(Boolean)
    .join('')
    .slice(0, 2)
    .toUpperCase() || 'ST';
  const displayFirstName = (user.firstName && typeof user.firstName === 'string' && !user.firstName.toLowerCase().includes('president'))
    ? user.firstName
    : (user.first_name && typeof user.first_name === 'string' && !user.first_name.toLowerCase().includes('president'))
      ? user.first_name
      : displayName.split(' ')[0];

  return (
    <div className="min-h-screen bg-[#f8fafc] dark:bg-[#041801] text-gray-900 dark:text-white flex flex-col font-sans selection:bg-[#138601] selection:text-white print:pl-0">

      {/* ─── Desktop Collapsible Sidebar (Icon Rail <-> Expanded Sidebar) ─── */}
      <aside
        className={`hidden md:flex fixed left-0 top-16 bottom-0 flex-col justify-between py-3.5 border-r z-30 select-none print:hidden transition-all duration-300 ease-in-out ${
          sidebarOpen ? 'w-64' : 'w-16 items-center'
        } ${
          isDark
            ? 'bg-[#083002] border-[#138601]/25 text-white'
            : 'bg-white border-gray-200 text-gray-900'
        }`}
        aria-label="Portal navigation sidebar"
      >
        {/* Navigation Items Column */}
        <div className="flex-1 overflow-y-auto overflow-x-hidden sidebar-scroll w-full">
          <nav
            className={`flex flex-col gap-1.5 w-full ${sidebarOpen ? 'px-3' : 'items-center px-2'}`}
            aria-label="Quick Navigation"
          >
            {navItems.map((item) => {
              const active = isItemActive(item.path);
              const Icon = item.icon;
              return (
                <Link
                  key={item.path}
                  to={item.path}
                  title={!sidebarOpen ? item.label : undefined}
                  className={`rounded-xl flex items-center transition-all relative group cursor-pointer ${
                    sidebarOpen
                      ? 'w-full justify-between px-3.5 py-2.5 text-sm font-medium'
                      : 'w-10 h-10 justify-center'
                  } ${
                    active
                      ? 'bg-[#138601] text-white shadow-xs font-semibold'
                      : isDark
                      ? 'text-green-100/80 hover:text-white hover:bg-[#041801]/70 border border-transparent hover:border-[#138601]/20'
                      : 'text-gray-600 hover:text-gray-900 hover:bg-gray-100 border border-transparent'
                  }`}
                >
                  <div className={`flex items-center ${sidebarOpen ? 'gap-3 min-w-0' : 'justify-center'}`}>
                    <Icon className="w-5 h-5 shrink-0" />
                    {sidebarOpen && <span className="truncate">{item.label}</span>}
                  </div>
                  {sidebarOpen && active && <ChevronRight className="w-4 h-4 text-white shrink-0" />}

                  {/* Tooltip on hover when collapsed */}
                  {!sidebarOpen && (
                    <span className="absolute left-full ml-2.5 px-2.5 py-1 rounded bg-gray-900 text-white dark:bg-white dark:text-gray-900 text-xs font-medium whitespace-nowrap opacity-0 pointer-events-none group-hover:opacity-100 transition-opacity z-50 shadow-lg">
                      {item.label}
                    </span>
                  )}
                </Link>
              );
            })}
          </nav>
        </div>

        {/* Bottom Tools Column: Theme, Settings, Sign Out */}
        <div
          className={`flex flex-col gap-1.5 w-full pt-3 mt-2 border-t border-gray-100 dark:border-[#138601]/20 shrink-0 ${
            sidebarOpen ? 'px-3' : 'items-center px-2'
          }`}
        >
          {/* Theme Toggle */}
          <button
            type="button"
            onClick={toggleTheme}
            title={!sidebarOpen ? (isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode') : undefined}
            className={`rounded-xl flex items-center text-gray-600 dark:text-green-200/80 hover:text-gray-900 dark:hover:text-white hover:bg-gray-100 dark:hover:bg-[#041801]/70 transition-all cursor-pointer relative group ${
              sidebarOpen ? 'w-full gap-3 px-3.5 py-2.5 text-sm font-medium' : 'w-10 h-10 justify-center'
            }`}
          >
            {isDark ? <Sun className="w-5 h-5 text-amber-400 shrink-0" /> : <Moon className="w-5 h-5 shrink-0" />}
            {sidebarOpen && <span className="truncate">{isDark ? 'Light Mode' : 'Dark Mode'}</span>}
            {!sidebarOpen && (
              <span className="absolute left-full ml-2.5 px-2.5 py-1 rounded bg-gray-900 text-white dark:bg-white dark:text-gray-900 text-xs font-medium whitespace-nowrap opacity-0 pointer-events-none group-hover:opacity-100 transition-opacity z-50 shadow-lg">
                {isDark ? 'Light Mode' : 'Dark Mode'}
              </span>
            )}
          </button>

          {/* Manage Password / Settings */}
          <button
            type="button"
            onClick={() => setIsSettingsOpen(true)}
            title={!sidebarOpen ? 'Manage Password / Settings' : undefined}
            className={`rounded-xl flex items-center text-gray-600 dark:text-green-200/80 hover:text-gray-900 dark:hover:text-white hover:bg-gray-100 dark:hover:bg-[#041801]/70 transition-all cursor-pointer relative group ${
              sidebarOpen ? 'w-full gap-3 px-3.5 py-2.5 text-sm font-medium' : 'w-10 h-10 justify-center'
            }`}
          >
            <Settings className="w-5 h-5 shrink-0" />
            {sidebarOpen && <span className="truncate">Settings</span>}
            {!sidebarOpen && (
              <span className="absolute left-full ml-2.5 px-2.5 py-1 rounded bg-gray-900 text-white dark:bg-white dark:text-gray-900 text-xs font-medium whitespace-nowrap opacity-0 pointer-events-none group-hover:opacity-100 transition-opacity z-50 shadow-lg">
                Settings
              </span>
            )}
          </button>

          {/* Sign Out */}
          <button
            type="button"
            onClick={handleLogout}
            title={!sidebarOpen ? 'Sign Out' : undefined}
            className={`rounded-xl flex items-center text-red-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 transition-all cursor-pointer relative group ${
              sidebarOpen ? 'w-full gap-3 px-3.5 py-2.5 text-sm font-medium' : 'w-10 h-10 justify-center'
            }`}
          >
            <CirclePower className="w-5 h-5 shrink-0" />
            {sidebarOpen && <span className="truncate">Sign Out</span>}
            {!sidebarOpen && (
              <span className="absolute left-full ml-2.5 px-2.5 py-1 rounded bg-red-600 text-white text-xs font-medium whitespace-nowrap opacity-0 pointer-events-none group-hover:opacity-100 transition-opacity z-50 shadow-lg">
                Sign Out
              </span>
            )}
          </button>
        </div>
      </aside>

      {/* Top Header - Spans full width from extreme left to extreme right */}
      <header className={`sticky top-0 z-50 w-full border-b print:hidden ${isDark
          ? 'bg-[#083002] border-[#138601]/25 text-white'
          : 'bg-white border-gray-200 text-gray-900'
        }`}>
        <div className="w-full h-16 flex items-center justify-between pr-4 sm:pr-6 md:pr-8">

          {/* Left: Hamburger Aligned Directly Above Icon Rail (w-16) + Logo */}
          <div className="flex items-center">
            {/* Hamburger button container aligned with the w-16 icon rail below */}
            <div className="w-16 h-16 flex items-center justify-center shrink-0">
              <button
                type="button"
                onClick={() => setSidebarOpen(!sidebarOpen)}
                className={`w-11 h-11 sm:w-12 sm:h-12 rounded-xl flex items-center justify-center transition-all cursor-pointer ${
                  isDark
                    ? 'text-gray-200 hover:text-white hover:bg-[#041801]/70 active:scale-95'
                    : 'text-gray-700 hover:text-gray-900 hover:bg-gray-100 active:scale-95'
                }`}
                title={sidebarOpen ? "Close navigation menu" : "Open navigation menu"}
                aria-label={sidebarOpen ? "Close navigation menu" : "Open navigation menu"}
              >
                {sidebarOpen ? <X className="w-6.5 h-6.5" strokeWidth={2.4} /> : <Menu className="w-6.5 h-6.5" strokeWidth={2.4} />}
              </button>
            </div>

            <Link to="/dashboard" className="flex items-center shrink-0 pl-1">
              <img src={isDark ? logoDark : logoLight} alt="NACOS FUTO Logo" className="h-8 md:h-9 w-auto object-contain" />
            </Link>
          </div>

          {/* Right actions: Notifications, Settings, Theme toggle, Profile Avatar, and Mobile Menu Toggle */}
          <div className="flex items-center space-x-2 sm:space-x-3">

            {/* Notification Bell Icon & Dropdown */}
            <div className="relative" ref={notifRef}>
              <button
                type="button"
                onClick={() => {
                  setNotificationsOpen(!notificationsOpen);
                  setProfileDropdownOpen(false);
                }}
                className={`p-2 rounded text-gray-600 dark:text-green-300 hover:bg-gray-100 dark:hover:bg-[#041801] border border-transparent dark:border-[#138601]/20 transition-colors relative cursor-pointer ${notificationsOpen ? 'bg-gray-100 dark:bg-[#041801]' : ''
                  }`}
                aria-label="View notifications"
                title="Notifications"
              >
                <Bell className="w-4 h-4" />
                {portalNotices.length > 0 && (
                  <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-[#138601] ring-2 ring-white dark:ring-[#083002]"></span>
                )}
              </button>

              {/* Notifications Dropdown Menu (Strictly Live Supabase Sourced - Zero Hardcoded Items) */}
              {notificationsOpen && (
                <div className="absolute right-0 mt-2 w-80 rounded-lg bg-white dark:bg-[#083002] border border-gray-200 dark:border-[#138601]/40 shadow-xl z-50 overflow-hidden py-1 animate-in fade-in slide-in-from-top-2 duration-150">
                  <div className="px-4 py-2.5 border-b border-gray-100 dark:border-[#138601]/20 flex items-center justify-between bg-gray-50/50 dark:bg-[#041801]/30">
                    <h4 className="text-xs font-bold text-gray-900 dark:text-white uppercase tracking-wider">Notifications</h4>
                    <span className="text-[10px] font-semibold text-[#138601] dark:text-[#4bd043] bg-green-50 dark:bg-[#138601]/20 px-2 py-0.5 rounded border border-[#138601]/20">
                      {portalNotices.length > 0 ? `${portalNotices.length} New` : '0 New'}
                    </span>
                  </div>

                  <div className="divide-y divide-gray-100 dark:divide-[#138601]/10 text-xs max-h-72 overflow-y-auto">
                    {isLoadingNotices ? (
                      <div className="p-4 text-center text-xs text-gray-400">Loading notifications...</div>
                    ) : portalNotices.length === 0 ? (
                      <div className="p-6 text-center text-xs text-gray-500 dark:text-green-200/70 space-y-1">
                        <Bell className="w-6 h-6 mx-auto text-gray-300 dark:text-gray-600 mb-1" />
                        <p className="font-semibold text-gray-700 dark:text-gray-300">No active notifications</p>
                        <p className="text-[11px] text-gray-400">Official circulars and bulletins will appear here.</p>
                      </div>
                    ) : (
                      portalNotices.slice(0, 5).map((n) => (
                        <div
                          key={n.id}
                          onClick={() => {
                            setActivePopupNotice(n);
                            setNotificationsOpen(false);
                          }}
                          className="p-3 hover:bg-gray-50 dark:hover:bg-[#041801]/60 transition-colors cursor-pointer group text-left"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <p className="font-semibold text-gray-900 dark:text-white group-hover:text-[#138601] dark:group-hover:text-[#4bd043] line-clamp-1">
                              {n.title}
                            </p>
                            {n.is_urgent && (
                              <span className="shrink-0 text-[9px] font-bold uppercase tracking-wider text-red-600 bg-red-50 dark:bg-red-950/40 px-1.5 py-0.5 rounded border border-red-200 dark:border-red-800">
                                Urgent
                              </span>
                            )}
                          </div>
                          <p className="text-gray-500 dark:text-green-200/70 text-[11px] mt-0.5 line-clamp-2">
                            {n.content || n.excerpt}
                          </p>
                          <span className="text-[10px] text-gray-400 mt-1 block">
                            {n.published_date}
                          </span>
                        </div>
                      ))
                    )}
                  </div>

                  <div className="px-4 py-2 border-t border-gray-100 dark:border-[#138601]/20 bg-gray-50/50 dark:bg-[#041801]/40 text-center">
                    <Link
                      to="/notices"
                      onClick={() => setNotificationsOpen(false)}
                      className="text-[11px] font-bold text-[#138601] dark:text-[#4bd043] hover:underline inline-flex items-center gap-1 cursor-pointer"
                    >
                      View all notices & circulars &rarr;
                    </Link>
                  </div>
                </div>
              )}
            </div>

            {/* Profile Avatar & Interactive Dropdown Menu */}
            <div className="relative" ref={profileRef}>
              <button
                type="button"
                onClick={() => {
                  setProfileDropdownOpen(!profileDropdownOpen);
                  setNotificationsOpen(false);
                }}
                className="flex items-center gap-2 p-1 pl-1.5 pr-2.5 rounded-xl hover:bg-gray-100 dark:hover:bg-[#041801] border border-gray-200/80 dark:border-[#138601]/30 transition-all cursor-pointer group"
                title="User Profile Menu"
              >
                <div className="w-8 h-8 rounded-full overflow-hidden bg-[#138601] flex items-center justify-center text-white font-bold text-xs ring-2 ring-[#138601]/30 shrink-0">
                  {avatarUrl ? (
                    <img
                      key={avatarUrl}
                      src={avatarUrl}
                      alt={displayName}
                      className="w-full h-full object-cover"
                      onError={(e) => {
                        e.target.onerror = null;
                        e.target.style.display = 'none';
                      }}
                    />
                  ) : (
                    displayInitials
                  )}
                </div>
                <span className="hidden sm:inline text-xs font-semibold text-gray-800 dark:text-white max-w-[120px] truncate">
                  {displayFirstName}
                </span>
                <ChevronDown className={`w-3.5 h-3.5 text-gray-400 group-hover:text-gray-700 dark:text-green-300 transition-transform ${profileDropdownOpen ? 'rotate-180' : ''}`} />
              </button>

              {/* Profile Dropdown Menu */}
              {profileDropdownOpen && (
                <div className="absolute right-0 mt-2 w-64 rounded bg-white dark:bg-[#083002] border border-gray-200 dark:border-[#138601]/40 shadow-xl z-50 overflow-hidden py-2 animate-in fade-in slide-in-from-top-2 duration-150">
                  {/* User Details Header */}
                  <div className="px-4 py-3 border-b border-gray-100 dark:border-[#138601]/20">
                    <p className="text-sm font-bold text-gray-900 dark:text-white truncate">
                      {displayName}
                    </p>
                    <p className="text-xs text-gray-500 dark:text-green-200/80 font-mono mt-0.5 truncate">
                      {displayMatric}
                    </p>
                  </div>

                  {/* Dropdown Navigation Links */}
                  <div className="py-1">
                    <Link
                      to="/profile"
                      onClick={() => setProfileDropdownOpen(false)}
                      className="flex items-center gap-2.5 px-4 py-2.5 text-xs font-medium text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-[#041801]/60 hover:text-[#138601] dark:hover:text-[#4bd043] transition-colors"
                    >
                      <User className="w-4 h-4 text-gray-400 dark:text-green-400" />
                      <span>Student Profile</span>
                    </Link>

                    {/* Manage Password / Settings inside Profile Dropdown */}
                    <button
                      type="button"
                      onClick={() => {
                        setProfileDropdownOpen(false);
                        setIsSettingsOpen(true);
                      }}
                      className="w-full flex items-center gap-2.5 px-4 py-2.5 text-xs font-medium text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-[#041801]/60 hover:text-[#138601] dark:hover:text-[#4bd043] transition-colors text-left cursor-pointer"
                    >
                      <Settings className="w-4 h-4 text-gray-400 dark:text-green-400" />
                      <span>Manage Password & Security</span>
                    </button>

                    {/* Dark Mode Toggle inside Profile Dropdown */}
                    <button
                      type="button"
                      onClick={toggleTheme}
                      className="w-full flex items-center justify-between px-4 py-2.5 text-xs font-medium text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-[#041801]/60 hover:text-[#138601] dark:hover:text-[#4bd043] transition-colors text-left cursor-pointer"
                    >
                      <div className="flex items-center gap-2.5">
                        {isDark ? (
                          <Sun className="w-4 h-4 text-amber-400" />
                        ) : (
                          <Moon className="w-4 h-4 text-gray-500 dark:text-green-400" />
                        )}
                        <span>{isDark ? 'Light Mode' : 'Dark Mode'}</span>
                      </div>
                      <span className="text-[10px] text-gray-400 font-medium bg-gray-100 dark:bg-[#041801] px-2 py-0.5 rounded-md">
                        {isDark ? 'Active' : 'Off'}
                      </span>
                    </button>

                    <a
                      href={getAppUrls().website}
                      target="_blank"
                      rel="noreferrer"
                      onClick={() => setProfileDropdownOpen(false)}
                      className="flex items-center gap-2.5 px-4 py-2.5 text-xs font-medium text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-[#041801]/60 hover:text-[#138601] dark:hover:text-[#4bd043] transition-colors"
                    >
                      <Globe className="w-4 h-4 text-gray-400 dark:text-green-400" />
                      <span>Main Website</span>
                    </a>
                  </div>

                  {/* Sign Out Action */}
                  <div className="pt-1 border-t border-gray-100 dark:border-[#138601]/20">
                    <button
                      type="button"
                      onClick={() => {
                        setProfileDropdownOpen(false);
                        handleLogout();
                      }}
                      className="w-full flex items-center gap-2.5 px-4 py-2.5 text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors text-left cursor-pointer"
                    >
                      <span>Sign Out</span>
                    </button>
                  </div>
                </div>
              )}
            </div>

          </div>

        </div>
      </header>

      {/* ─── Password Management / Settings Modal ─── */}
      <AnimatePresence>
        {isSettingsOpen && (
          <motion.div
            role="dialog"
            aria-modal="true"
            data-lenis-prevent="true"
            variants={modalBackdropVariants}
            initial="hidden"
            animate="visible"
            exit="exit"
            className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
          >
            <motion.div
              variants={modalDialogVariants}
              initial="hidden"
              animate="visible"
              exit="exit"
              className="bg-white dark:bg-[#083002] border border-gray-200 dark:border-[#138601]/40 rounded w-full max-w-md shadow-2xl overflow-hidden"
            >
            <div className="p-5 border-b border-gray-100 dark:border-[#138601]/25 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded bg-green-50 dark:bg-[#138601]/20 text-[#138601] dark:text-[#4bd043] flex items-center justify-center">
                  <Lock className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm sm:text-base font-bold text-gray-900 dark:text-white">Manage Password</h3>
                  <p className="text-[11px] text-gray-500 dark:text-green-200/70">Update your student account security credentials</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setIsSettingsOpen(false);
                  setPasswordError('');
                  setPasswordSuccess('');
                }}
                className="p-1.5 rounded text-gray-400 hover:text-gray-700 dark:hover:text-white hover:bg-gray-100 dark:hover:bg-[#041801] transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handlePasswordChange} className="p-5 space-y-4">
              {passwordError && (
                <div className="p-3 rounded bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/50 text-xs text-red-600 dark:text-red-300 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{passwordError}</span>
                </div>
              )}

              {passwordSuccess && (
                <div className="p-3 rounded bg-green-50 dark:bg-[#138601]/20 border border-green-200 dark:border-[#138601]/40 text-xs text-[#138601] dark:text-[#4bd043] flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{passwordSuccess}</span>
                </div>
              )}

              <div>
                <label className="text-xs font-semibold text-gray-700 dark:text-green-200 block mb-1">
                  Current Password
                </label>
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  placeholder="Enter current password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-xs sm:text-sm rounded border border-gray-200 dark:border-[#138601]/40 bg-white dark:bg-[#041801] text-gray-900 dark:text-white placeholder-gray-400 focus:outline-none focus:ring-1 focus:ring-[#138601]"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-gray-700 dark:text-green-200 block mb-1">
                  New Password
                </label>
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  placeholder="At least 6 characters"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-xs sm:text-sm rounded border border-gray-200 dark:border-[#138601]/40 bg-white dark:bg-[#041801] text-gray-900 dark:text-white placeholder-gray-400 focus:outline-none focus:ring-1 focus:ring-[#138601]"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-gray-700 dark:text-green-200 block mb-1">
                  Confirm New Password
                </label>
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  placeholder="Re-enter new password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-xs sm:text-sm rounded border border-gray-200 dark:border-[#138601]/40 bg-white dark:bg-[#041801] text-gray-900 dark:text-white placeholder-gray-400 focus:outline-none focus:ring-1 focus:ring-[#138601]"
                />
              </div>

              <div className="flex items-center justify-between pt-1">
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="text-xs text-gray-500 dark:text-green-200/80 hover:text-gray-900 dark:hover:text-white inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  <span>{showPassword ? 'Hide Passwords' : 'Show Passwords'}</span>
                </button>
              </div>

              <div className="pt-2 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setIsSettingsOpen(false);
                    setPasswordError('');
                    setPasswordSuccess('');
                  }}
                  className="px-4 py-2 rounded text-xs font-semibold text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-[#041801] border border-gray-200 dark:border-[#138601]/30 transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isChangingPassword}
                  className="px-5 py-2 rounded text-xs font-semibold text-white bg-[#138601] hover:bg-[#0f6c01] shadow-xs transition-colors cursor-pointer disabled:opacity-50"
                >
                  {isChangingPassword ? 'Updating...' : 'Update Password'}
                </button>
              </div>
            </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Mobile Off-Canvas Navigation Sidebar Drawer & Backdrop (< md only) */}
      <AnimatePresence>
        {sidebarOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            className="md:hidden fixed inset-x-0 top-16 bottom-0 z-40 bg-black/50 backdrop-blur-xs print:hidden"
            onClick={() => setSidebarOpen(false)}
            aria-hidden="true"
          />
        )}
      </AnimatePresence>

      <aside
        className={`md:hidden fixed top-16 left-0 bottom-0 z-40 w-72 max-w-[85vw] flex flex-col justify-between overflow-y-auto sidebar-scroll transition-transform duration-300 ease-in-out print:hidden ${
          isDark
            ? 'bg-[#083002] border-r border-[#138601]/30 text-white shadow-2xl'
            : 'bg-white border-r border-gray-200 text-gray-900 shadow-2xl'
        } ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full pointer-events-none'
        }`}
      >
        {/* Drawer Scrollable Navigation Body */}
        <div className="flex-1 overflow-y-auto sidebar-scroll p-4 space-y-4">
          {/* Navigation Links */}
          <nav className="space-y-1.5">
            {navItems.map((item) => {
              const active = isItemActive(item.path);
              const Icon = item.icon;
              return (
                <Link
                  key={item.path}
                  to={item.path}
                  onClick={() => setSidebarOpen(false)}
                  className={`flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all cursor-pointer ${
                    active
                      ? 'bg-[#138601] text-white shadow-xs font-semibold'
                      : isDark
                      ? 'text-green-100/90 hover:text-white hover:bg-[#041801]/70 border border-transparent hover:border-[#138601]/20'
                      : 'text-gray-700 hover:text-gray-900 hover:bg-[#f1f3f5] border border-transparent'
                  }`}
                >
                  <div className="flex items-center space-x-3">
                    <Icon className={`w-4.5 h-4.5 shrink-0 ${active ? 'text-white' : isDark ? 'text-[#4bd043]' : 'text-gray-500'}`} />
                    <span className="truncate">{item.label}</span>
                  </div>
                  {active && <ChevronRight className="w-4 h-4 text-white shrink-0" />}
                </Link>
              );
            })}
          </nav>
        </div>

        {/* Mobile Bottom Tools */}
        <div className="p-4 border-t border-gray-100 dark:border-[#138601]/20 space-y-1.5 shrink-0">
          <button
            type="button"
            onClick={toggleTheme}
            className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium text-gray-700 dark:text-green-200/80 hover:bg-gray-100 dark:hover:bg-[#041801]/70 transition-colors cursor-pointer"
          >
            {isDark ? <Sun className="w-4.5 h-4.5 text-amber-400 shrink-0" /> : <Moon className="w-4.5 h-4.5 shrink-0" />}
            <span>{isDark ? 'Light Mode' : 'Dark Mode'}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setSidebarOpen(false);
              setIsSettingsOpen(true);
            }}
            className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium text-gray-700 dark:text-green-200/80 hover:bg-gray-100 dark:hover:bg-[#041801]/70 transition-colors cursor-pointer"
          >
            <Settings className="w-4.5 h-4.5 shrink-0" />
            <span>Settings</span>
          </button>
          <button
            type="button"
            onClick={handleLogout}
            className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors cursor-pointer"
          >
            <CirclePower className="w-4.5 h-4.5 shrink-0" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* MAIN BODY VIEW - Smoothly adjusts to sidebar width on desktop without overlapping */}
      <div
        className={`flex-1 w-full min-w-0 min-h-0 transition-all duration-300 ease-in-out print:pl-0 ${
          sidebarOpen ? 'md:pl-64' : 'md:pl-16'
        }`}
      >
        <main className="w-full max-w-[90rem] mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-6 overflow-x-hidden print:p-0 print:m-0 print:max-w-none print:w-full">
          {children}
        </main>
      </div>

      {/* Institutional Login Urgent Pop-up Notice */}
      <NoticeModal
        notice={activePopupNotice}
        isOpen={Boolean(activePopupNotice)}
        onClose={() => setActivePopupNotice(null)}
      />

    </div>
  );
};

export default PortalLayout;
