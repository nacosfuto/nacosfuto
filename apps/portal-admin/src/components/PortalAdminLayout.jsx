import React, { useState, useEffect } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { 
  LayoutDashboard, 
  Users, 
  ShieldCheck, 
  Image as ImageIcon, 
  BookOpen,
  Settings, 
  CirclePower, 
  Menu, 
  X, 
  Sun, 
  Moon, 
  ChevronRight, 
  Shield, 
  CreditCard,
  GraduationCap,
  Globe,
  ExternalLink,
  Bell,
  Award,
  Lock,
  Vote,
  PanelLeftClose,
  PanelLeftOpen,
  LogOut
} from 'lucide-react';
import { useTheme } from '../context/ThemeContext';
import { getPortalAdminSession, logoutPortalAdmin } from '@nacos/auth';
import { getAppUrls } from '@nacos/config/urls';
import logoDark from '../assets/full-logo-dark.png';
import logoLight from '../assets/full-logo-light.png';

export const PortalAdminLayout = ({ children, title, subtitle }) => {
  const location = useLocation();
  const navigate = useNavigate();
  const { theme, toggleTheme } = useTheme();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [admin, setAdmin] = useState(null);

  // Close sidebar drawer on route navigation
  useEffect(() => {
    setSidebarOpen(false);
  }, [location.pathname]);

  // 1-Hour Inactivity Watchdog & Auto-Logout for Portal Admin
  useEffect(() => {
    const ONE_HOUR_MS = 60 * 60 * 1000;
    const now = Date.now();

    const session = getPortalAdminSession();
    if (!session) {
      navigate('/login');
      return;
    }
    setAdmin(session);

    const lastActivity = parseInt(localStorage.getItem('nacos_portal_admin_last_activity') || '0', 10);
    if (lastActivity && (now - lastActivity >= ONE_HOUR_MS)) {
      logoutPortalAdmin();
      localStorage.removeItem('nacos_portal_admin_last_activity');
      navigate('/login?reason=inactivity', { replace: true });
      return;
    }

    localStorage.setItem('nacos_portal_admin_last_activity', now.toString());

    let lastRecorded = now;
    const recordActivity = () => {
      const current = Date.now();
      if (current - lastRecorded > 10000) {
        lastRecorded = current;
        localStorage.setItem('nacos_portal_admin_last_activity', current.toString());
      }
    };

    const checkInactivity = () => {
      const s = getPortalAdminSession();
      if (!s) return;
      const act = parseInt(localStorage.getItem('nacos_portal_admin_last_activity') || '0', 10);
      if (act && (Date.now() - act >= ONE_HOUR_MS)) {
        logoutPortalAdmin();
        localStorage.removeItem('nacos_portal_admin_last_activity');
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

  const handleSignOut = async () => {
    localStorage.removeItem('nacos_portal_admin_last_activity');
    await logoutPortalAdmin();
    navigate('/login');
  };

  const isDark = theme === 'dark';

  const navItems = [
    { label: 'Portal Overview', path: '/', icon: LayoutDashboard, exact: true },
    { label: 'Student Registry', path: '/students', icon: Users },
    { label: 'Dues Management', path: '/dues', icon: CreditCard },
    { label: 'ID Card Applications', path: '/id-cards', icon: ShieldCheck },
    { label: 'Course Management', path: '/courses', icon: BookOpen },
    { label: 'Results & Grades', path: '/results', icon: Award },
    { label: 'Notices & Bulletins', path: '/notices', icon: Bell },
    { label: 'Resource Hub', path: '/resources', icon: BookOpen },
    { label: 'Student Media', path: '/media', icon: ImageIcon },
    { label: 'Portal Settings', path: '/settings', icon: Settings }
  ];

  const isActive = (item) => {
    if (item.exact) {
      return location.pathname === '/' || location.pathname === '/dashboard';
    }
    return location.pathname.startsWith(item.path);
  };

  const displayName = admin?.full_name || 'Portal Officer';
  const displayEmail = admin?.email || 'ict.nacosfuto@gmail.com';
  const displayInitials = displayName
    .split(/\s+/)
    .map(w => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase() || 'PO';

  return (
    <div className="min-h-screen bg-[#f8fafc] dark:bg-[#041801] text-slate-900 dark:text-white flex flex-col font-sans selection:bg-[#138601] selection:text-white print:pl-0">

      {/* ─── Desktop Collapsible Sidebar ─── */}
      <aside
        className={`hidden md:flex fixed inset-y-0 left-0 flex-col border-r z-40 select-none print:hidden transition-all duration-200 ${
          sidebarCollapsed ? 'w-16' : 'w-64'
        } ${
          isDark
            ? 'bg-[#083002] border-[#138601]/25 text-white'
            : 'bg-white border-slate-200 text-slate-900'
        }`}
        aria-label="Portal admin navigation"
      >
        {/* Top Brand Row (h-16 border-b aligns flush with top header bar) */}
        <div className={`h-16 border-b shrink-0 flex items-center ${
          sidebarCollapsed ? 'justify-center px-2' : 'justify-between px-4'
        } ${isDark ? 'border-[#138601]/25' : 'border-slate-200'}`}>
          {!sidebarCollapsed && (
            <Link to="/" className="flex items-center gap-2 min-w-0">
              <img src={isDark ? logoDark : logoLight} alt="NACOS FUTO" className="h-7 w-auto object-contain shrink-0" />
              <span className="px-1.5 py-0.5 rounded-[var(--radius-control)] border border-slate-200 dark:border-[#138601]/35 text-[10px] font-semibold text-slate-500 dark:text-green-300 uppercase tracking-wider shrink-0">
                Portal
              </span>
            </Link>
          )}
          <button
            type="button"
            onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
            title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="w-8 h-8 rounded-[var(--radius-control)] flex items-center justify-center text-slate-400 hover:text-slate-700 dark:text-green-200/70 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/5 transition-colors cursor-pointer shrink-0"
          >
            {sidebarCollapsed ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
          </button>
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 overflow-y-auto sidebar-scroll px-3 py-3 space-y-0.5" aria-label="Portal Admin Navigation">
          {navItems.map((item) => {
            const active = isActive(item);
            const Icon = item.icon;
            return (
              <Link
                key={item.path}
                to={item.path}
                title={sidebarCollapsed ? item.label : undefined}
                className={`flex items-center rounded-[var(--radius-control)] text-[13px] transition-colors relative group cursor-pointer ${
                  sidebarCollapsed ? 'justify-center w-10 h-10 mx-auto' : 'gap-3 px-3 py-2'
                } ${
                  active
                    ? isDark
                      ? 'bg-[#138601]/25 text-[#4bd043] font-semibold'
                      : 'bg-[#138601]/10 text-[#138601] font-semibold'
                    : isDark
                    ? 'text-green-100/75 hover:text-white hover:bg-white/5 font-medium'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50 font-medium'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" strokeWidth={1.75} />
                {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
                {sidebarCollapsed && (
                  <span className="absolute left-full ml-2.5 px-2.5 py-1 rounded-[var(--radius-control)] bg-slate-900 text-white dark:bg-white dark:text-slate-900 text-xs font-medium whitespace-nowrap opacity-0 pointer-events-none group-hover:opacity-100 transition-opacity z-50 shadow-[var(--shadow-md)]">
                    {item.label}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>

        {/* Bottom Profile & Outlined Sign Out */}
        <div className={`p-3 border-t shrink-0 space-y-2.5 ${
          isDark ? 'border-[#138601]/25' : 'border-slate-200'
        }`}>
          {!sidebarCollapsed ? (
            <>
              <div className="px-1 min-w-0">
                <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                  {displayName}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-green-200/60 truncate">
                  {displayEmail}
                </p>
              </div>
              <button
                type="button"
                onClick={handleSignOut}
                className="w-full h-9 px-3 rounded-[var(--radius-control)] border border-slate-200 dark:border-[#138601]/30 text-xs font-medium text-slate-700 dark:text-green-100 hover:bg-slate-50 dark:hover:bg-white/5 transition-colors flex items-center justify-center gap-2 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5 text-slate-500 dark:text-green-300" />
                <span>Sign Out</span>
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={handleSignOut}
              title="Sign Out"
              className="w-10 h-10 mx-auto rounded-[var(--radius-control)] border border-slate-200 dark:border-[#138601]/30 flex items-center justify-center text-slate-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
            </button>
          )}
        </div>
      </aside>

      {/* ─── Right Main Column (Header + Content) ─── */}
      <div className={`flex-1 flex flex-col min-w-0 transition-all duration-200 print:pl-0 ${
        sidebarCollapsed ? 'md:pl-16' : 'md:pl-64'
      }`}>

      {/* ─── Top Header (h-16 border-b aligns flush with sidebar header) ─── */}
      <header className={`sticky top-0 z-30 w-full h-16 border-b print:hidden ${
        isDark
          ? 'bg-[#083002] border-[#138601]/25 text-white'
          : 'bg-white border-slate-200 text-slate-900'
      }`}>
        <div className="w-full h-full flex items-center justify-between px-4 sm:px-6">
          
          {/* Left: Mobile Toggle + Clean Console Label */}
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(!sidebarOpen)}
              className="md:hidden w-9 h-9 rounded-[var(--radius-control)] border border-slate-200 dark:border-[#138601]/30 flex items-center justify-center text-slate-700 dark:text-white hover:bg-slate-50 dark:hover:bg-white/5 transition-colors cursor-pointer"
              title={sidebarOpen ? "Close navigation menu" : "Open navigation menu"}
              aria-label={sidebarOpen ? "Close navigation menu" : "Open navigation menu"}
            >
              {sidebarOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            </button>

            <div className="flex items-center gap-2 text-[13px] font-medium text-slate-700 dark:text-green-100 truncate">
              <GraduationCap className="w-4 h-4 text-slate-400 dark:text-green-300 shrink-0" strokeWidth={1.75} />
              <span className="truncate">NACOS Portal Administration</span>
            </div>
          </div>

          {/* Right Header Actions */}
          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            <a
              href={getAppUrls().portal}
              target="_blank"
              rel="noreferrer"
              className="hidden sm:inline-flex items-center gap-1.5 h-9 px-3.5 rounded-[var(--radius-control)] border border-slate-200 dark:border-[#138601]/30 text-xs font-medium text-slate-700 dark:text-green-100 hover:bg-slate-50 dark:hover:bg-white/5 transition-colors cursor-pointer"
              title="Open Main Student Portal"
            >
              <span>Student Portal</span>
              <ExternalLink className="w-3.5 h-3.5 text-slate-400" />
            </a>

            <button
              type="button"
              onClick={toggleTheme}
              title={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
              aria-label="Toggle theme"
              className="w-9 h-9 rounded-[var(--radius-control)] border border-slate-200 dark:border-[#138601]/30 flex items-center justify-center text-slate-600 dark:text-amber-400 hover:bg-slate-50 dark:hover:bg-white/5 transition-colors cursor-pointer"
            >
              {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </header>

      {/* ─── Mobile Off-Canvas Navigation Sidebar Drawer ─── */}
      <AnimatePresence>
        {sidebarOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            className="md:hidden fixed inset-0 z-40 bg-black/50 backdrop-blur-xs print:hidden"
            onClick={() => setSidebarOpen(false)}
            aria-hidden="true"
          />
        )}
      </AnimatePresence>

      <aside
        className={`md:hidden fixed inset-y-0 left-0 z-50 w-72 max-w-[85vw] flex flex-col justify-between overflow-y-auto sidebar-scroll transition-transform duration-300 ease-in-out print:hidden ${
          isDark
            ? 'bg-[#083002] border-r border-[#138601]/30 text-white shadow-2xl'
            : 'bg-white border-r border-slate-200 text-slate-900 shadow-2xl'
        } ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full pointer-events-none'
        }`}
      >
        {/* Drawer Scrollable Navigation Body */}
        <div className="flex-1 overflow-y-auto sidebar-scroll p-4 space-y-4">
          <div className="px-2 pb-1 flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-gray-400 dark:text-green-300/70">
              Admin Navigation
            </span>
            <span className="text-[10px] font-mono text-[#138601] dark:text-[#4bd043] bg-emerald-500/10 px-2 py-0.5 rounded">
              {admin?.assigned_level && admin.assigned_level !== 'all' ? `${admin.assigned_level}L Coordinator` : 'Full Access'}
            </span>
          </div>

          <nav className="space-y-1">
            {navItems.map((item) => {
              const active = isActive(item);
              const Icon = item.icon;
              return (
                <Link
                  key={item.path}
                  to={item.path}
                  onClick={() => setSidebarOpen(false)}
                  className={`flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-semibold transition-all ${
                    active
                      ? isDark
                        ? 'bg-[#138601] text-white shadow-sm font-bold'
                        : 'bg-[#138601] text-white shadow-sm font-bold'
                      : isDark
                      ? 'text-gray-300 hover:text-white hover:bg-white/5'
                      : 'text-gray-600 hover:text-gray-900 hover:bg-gray-100'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <Icon className={`w-4 h-4 ${active ? 'text-white' : 'text-gray-400'}`} />
                    <span>{item.label}</span>
                  </div>
                  {active && <ChevronRight className="w-3.5 h-3.5 text-white/80" />}
                </Link>
              );
            })}
          </nav>
        </div>

        {/* External Portals & Actions */}
        <div className="p-4 pt-3 border-t shrink-0 space-y-3 border-gray-100 dark:border-[#138601]/20">
          <div className="space-y-1.5">
            <a
              href={getAppUrls().portal}
              target="_blank"
              rel="noreferrer"
              className="w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-semibold bg-[#138601] hover:bg-[#0f6c01] text-white transition-all shadow-xs group"
              title="Open Main Student Portal"
            >
              <div className="flex items-center gap-2">
                <GraduationCap className="w-3.5 h-3.5" />
                <span>Main Student Portal</span>
              </div>
              <ExternalLink className="w-3 h-3 opacity-80 group-hover:translate-x-0.5 transition-transform" />
            </a>

            <a
              href={getAppUrls().electraAdmin}
              target="_blank"
              rel="noreferrer"
              className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-semibold border transition-all ${
                isDark
                  ? 'bg-purple-950/40 border-purple-800/40 text-purple-200 hover:bg-purple-900/40'
                  : 'bg-purple-50 border-purple-200 text-[#684BFD] hover:bg-purple-100'
              }`}
              title="Open Dedicated ELECTRA Election Commission Console"
            >
              <div className="flex items-center gap-2">
                <Vote className="w-3.5 h-3.5 text-[#684BFD]" />
                <span>Electra Commission</span>
              </div>
              <ExternalLink className="w-3 h-3 opacity-80" />
            </a>

            <div className="grid grid-cols-2 gap-1.5">
              <a
                href={getAppUrls().website}
                target="_blank"
                rel="noreferrer"
                className={`flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-lg text-[11px] font-medium border transition-colors ${
                  isDark
                    ? 'bg-white/5 border-[#138601]/25 text-gray-300 hover:text-white hover:bg-white/10'
                    : 'bg-gray-100 border-gray-200 text-gray-700 hover:bg-gray-200'
                }`}
                title="Open NACOS FUTO Main Website"
              >
                <Globe className="w-3 h-3 text-[#138601] dark:text-[#4bd043]" />
                <span>Website</span>
              </a>

              <a
                href={getAppUrls().adminHub}
                target="_blank"
                rel="noreferrer"
                className={`flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-lg text-[11px] font-medium border transition-colors ${
                  isDark
                    ? 'bg-white/5 border-[#138601]/25 text-green-300 hover:text-white hover:bg-[#138601]/20'
                    : 'bg-green-50 border-green-200 text-green-800 hover:bg-green-100'
                }`}
                title="Open Admin Command Center"
              >
                <Shield className="w-3 h-3 text-[#138601] dark:text-[#4bd043]" />
                <span>Hub</span>
              </a>
            </div>
          </div>

          {/* Profile Card & Theme/Signout in Drawer */}
          <div className="pt-2 border-t border-gray-100 dark:border-[#138601]/20 flex items-center justify-between">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-[#138601] text-white flex items-center justify-center font-bold text-xs shrink-0">
                {displayInitials}
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold text-gray-900 dark:text-white truncate">
                  {displayName}
                </p>
                <p className="text-[10px] text-gray-400 truncate font-mono">
                  {displayEmail}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={handleSignOut}
              className="p-2 rounded-lg text-red-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors"
              title="Sign Out"
            >
              <CirclePower className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* ─── Main Content Body ─── */}
      <div className="flex-1 w-full min-h-0 print:p-0 print:m-0 print:max-w-none print:w-full">
        <main className="w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6 overflow-x-hidden print:py-0 print:m-0 print:w-full">
          {(title || subtitle) && (
            <div>
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                {title || 'Portal Administration Dashboard'}
              </h1>
              {subtitle && (
                <p className="text-xs sm:text-sm text-slate-500 dark:text-green-200/70 mt-1">
                  {subtitle}
                </p>
              )}
            </div>
          )}
          {children}
        </main>
      </div>

      </div>

    </div>
  );
};

export default PortalAdminLayout;
