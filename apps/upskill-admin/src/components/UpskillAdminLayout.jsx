import React, { useState, useEffect } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  BookOpen,
  Layers,
  Video,
  Users,
  GraduationCap,
  Sliders,
  CirclePower,
  Menu,
  X,
  Sun,
  Moon,
  ExternalLink,
  Sparkles,
  Database,
  Globe,
  Vote,
  Shield,
  CreditCard,
  RefreshCw,
  Award
} from 'lucide-react';
import { useTheme } from '../context/ThemeContext';
import { getAppUrls } from '@nacos/config/urls';
import fullLogoDark from '../assets/full-logo-dark.png';
import fullLogoLight from '../assets/full-logo-light.png';

export const UpskillAdminLayout = ({
  children,
  activeTab = 'overview',
  onTabChange,
  badgeCounts = {},
  adminSession = null,
  onRefresh,
  isRefreshing = false,
  lastUpdated = null
}) => {
  const navigate = useNavigate();
  const { theme, toggleTheme } = useTheme();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const urls = getAppUrls();
  const isDark = theme === 'dark';

  const navItems = [
    { id: 'overview', label: 'Overview & KPIs', icon: LayoutDashboard },
    { id: 'courses', label: 'Courses Catalog', icon: BookOpen, count: badgeCounts.courses },
    { id: 'curriculum', label: 'Curriculum & Lessons', icon: Layers, count: badgeCounts.topics },
    { id: 'workshops', label: 'Live Workshops', icon: Video, count: badgeCounts.workshops },
    {
      id: 'instructors',
      label: 'Instructors & Review',
      icon: Users,
      badge: badgeCounts.pendingApps > 0 ? `${badgeCounts.pendingApps} new` : null,
      count: badgeCounts.instructors
    },
    { id: 'learners', label: 'Learners & Enrolments', icon: GraduationCap, count: badgeCounts.learners },
    { id: 'settings', label: 'System & Sync', icon: Sliders }
  ];

  const handleNavClick = (tabId) => {
    if (onTabChange) {
      onTabChange(tabId);
    }
    setSidebarOpen(false);
  };

  const handleSignOut = () => {
    try {
      localStorage.removeItem('nacos_portal_admin_session');
      localStorage.removeItem('nacos_website_admin_session');
      localStorage.removeItem('nacos_upskill_user');
      localStorage.removeItem('nacos_upskill_auth_token');
    } catch (_) {}
    window.location.href = urls.upskillHub || '/';
  };

  const displayName = adminSession?.name || 'Upskill Administrator';
  const displayEmail = adminSession?.email || 'admin@nacos.org.ng';
  const displayRole = adminSession?.role || 'Lead Tech Administrator';
  const displayBadge = adminSession?.badge || 'Super Admin';
  const displayInitials = displayName
    .split(/\s+/)
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase() || 'UA';

  return (
    <div className="min-h-screen bg-[#F8FAFC] dark:bg-[#07101E] text-gray-900 dark:text-white flex flex-col font-sans selection:bg-[#0056D2] selection:text-white">
      
      {/* ─── Collapsed Vertical Icon Rail (Starts below header at top-16) ─── */}
      <aside
        className={`hidden md:flex fixed left-0 top-16 bottom-0 w-16 flex-col justify-between items-center py-3.5 border-r z-30 select-none print:hidden transition-colors ${
          isDark
            ? 'bg-[#0B132B] border-blue-900/30 text-white'
            : 'bg-white border-gray-200 text-gray-900 shadow-xs'
        }`}
        aria-label="Collapsed upskill admin rail"
      >
        {/* Navigation Icons Column */}
        <div className="flex flex-col items-center gap-1.5 w-full">
          <nav className="flex flex-col items-center gap-1.5 w-full px-2" aria-label="Quick Navigation">
            {navItems.map((item) => {
              const active = activeTab === item.id;
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNavClick(item.id)}
                  title={item.label}
                  className={`w-10 h-10 rounded-xl flex items-center justify-center transition-all relative group cursor-pointer ${
                    active
                      ? 'bg-[#0056D2] text-white shadow-xs font-semibold'
                      : isDark
                      ? 'text-gray-400 hover:text-white hover:bg-blue-950/50 border border-transparent hover:border-blue-500/25'
                      : 'text-gray-500 hover:text-gray-900 hover:bg-gray-100 border border-transparent'
                  }`}
                >
                  <Icon className="w-5 h-5 shrink-0" />
                  
                  {/* Tooltip on hover */}
                  <span className="absolute left-full ml-2.5 px-2.5 py-1 rounded-md bg-gray-900 text-white dark:bg-white dark:text-gray-900 text-xs font-medium whitespace-nowrap opacity-0 pointer-events-none group-hover:opacity-100 transition-opacity z-50 shadow-lg">
                    {item.label}
                    {item.count !== undefined && ` (${item.count})`}
                  </span>
                </button>
              );
            })}
          </nav>
        </div>

        {/* Bottom Tools Column: Theme, Sign Out */}
        <div className="flex flex-col items-center gap-2 w-full px-2 pt-3 border-t border-gray-100 dark:border-blue-900/30">
          {/* Theme Toggle */}
          <button
            type="button"
            onClick={toggleTheme}
            title={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
            className="w-10 h-10 rounded-xl flex items-center justify-center text-gray-500 dark:text-blue-200/70 hover:text-gray-900 dark:hover:text-white hover:bg-gray-100 dark:hover:bg-blue-950/50 transition-all cursor-pointer relative group"
          >
            {isDark ? <Sun className="w-5 h-5 text-amber-400" /> : <Moon className="w-5 h-5" />}
            <span className="absolute left-full ml-2.5 px-2.5 py-1 rounded-md bg-gray-900 text-white dark:bg-white dark:text-gray-900 text-xs font-medium whitespace-nowrap opacity-0 pointer-events-none group-hover:opacity-100 transition-opacity z-50 shadow-lg">
              {isDark ? 'Light Mode' : 'Dark Mode'}
            </span>
          </button>

          {/* Quick Sign Out (Icon-Only button) */}
          <button
            type="button"
            onClick={handleSignOut}
            title="Sign Out"
            className="w-10 h-10 rounded-xl flex items-center justify-center text-red-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 transition-all cursor-pointer relative group"
          >
            <CirclePower className="w-5 h-5" />
            <span className="absolute left-full ml-2.5 px-2.5 py-1 rounded-md bg-red-600 text-white text-xs font-medium whitespace-nowrap opacity-0 pointer-events-none group-hover:opacity-100 transition-opacity z-50 shadow-lg">
              Sign Out
            </span>
          </button>
        </div>
      </aside>

      {/* ─── Top Header ─── */}
      <header
        className={`sticky top-0 z-40 w-full border-b print:hidden ${
          isDark
            ? 'bg-[#0B132B] border-blue-900/30 text-white'
            : 'bg-white border-gray-200 text-gray-900 shadow-xs'
        }`}
      >
        <div className="w-full h-16 flex items-center justify-between pr-4 sm:pr-6 md:pr-8">
          {/* Left: Hamburger Aligned Directly Above Icon Rail (w-16) + Brand */}
          <div className="flex items-center">
            {/* Hamburger button container aligned with the w-16 icon rail below */}
            <div className="w-16 h-16 flex items-center justify-center shrink-0">
              <button
                type="button"
                onClick={() => setSidebarOpen(!sidebarOpen)}
                className={`w-11 h-11 sm:w-12 sm:h-12 rounded-xl flex items-center justify-center transition-all cursor-pointer ${
                  isDark
                    ? 'text-gray-200 hover:text-white hover:bg-blue-950/50 active:scale-95'
                    : 'text-gray-700 hover:text-gray-900 hover:bg-gray-100 active:scale-95'
                }`}
                title={sidebarOpen ? 'Close navigation menu' : 'Open navigation menu'}
                aria-label={sidebarOpen ? 'Close navigation menu' : 'Open navigation menu'}
              >
                {sidebarOpen ? <X className="w-6 h-6" strokeWidth={2.4} /> : <Menu className="w-6 h-6" strokeWidth={2.4} />}
              </button>
            </div>

            <div className="flex items-center gap-3 shrink-0 pl-1">
              <img
                src={isDark ? fullLogoDark : fullLogoLight}
                alt="NACOS FUTO Upskill Hub"
                className="h-8 md:h-9 w-auto object-contain"
              />
              <div className="hidden sm:block border-l border-gray-200 dark:border-blue-500/30 pl-3">
                <span className="text-xs font-bold text-[#0056D2] dark:text-blue-400 tracking-wide uppercase block">
                  Upskill Admin
                </span>
                <span className="text-[10px] text-gray-500 dark:text-blue-200/60 block">
                  Learning & Creator Operations
                </span>
              </div>
            </div>
          </div>

          {/* Right Header Actions */}
          <div className="flex items-center gap-2 sm:gap-3">
            {/* Supabase Live Status Pill */}
            <div className="hidden md:flex items-center gap-2 px-3 py-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800/40 text-xs font-semibold">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              <span className="flex items-center gap-1.5">
                <Database className="w-3.5 h-3.5 text-[#0056D2] dark:text-blue-400" />
                <span>Supabase Live Sync</span>
              </span>
            </div>

            {/* Manual Refresh Trigger */}
            {onRefresh && (
              <button
                type="button"
                onClick={onRefresh}
                disabled={isRefreshing}
                className="p-2 sm:px-3 sm:py-1.5 rounded-xl text-xs font-semibold bg-gray-100 dark:bg-blue-950/50 hover:bg-gray-200 dark:hover:bg-blue-900/40 text-gray-700 dark:text-gray-200 border border-gray-200 dark:border-blue-900/40 transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                title="Refresh Live Data"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin text-[#0056D2]' : 'text-gray-500 dark:text-gray-400'}`} />
                <span className="hidden sm:inline">Sync</span>
              </button>
            )}

            {/* Launch Public Upskill Hub */}
            <a
              href={urls.upskillHub}
              target="_blank"
              rel="noreferrer"
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-[#0056D2] hover:bg-blue-700 text-white transition-all shadow-xs cursor-pointer"
              title="Open Public Upskill Hub"
            >
              <GraduationCap className="w-3.5 h-3.5" />
              <span>Public Hub</span>
              <ExternalLink className="w-3 h-3 opacity-80" />
            </a>

            {/* Theme Toggle Button */}
            <button
              type="button"
              onClick={toggleTheme}
              className="p-2 rounded-xl text-gray-500 dark:text-blue-200/70 hover:text-gray-900 dark:hover:text-white hover:bg-gray-100 dark:hover:bg-blue-950/50 transition-all cursor-pointer"
              title={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
            >
              {isDark ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
            </button>

            {/* Admin Profile Pill */}
            <div className="flex items-center gap-2 pl-2 border-l border-gray-200 dark:border-blue-900/40 text-xs">
              <div className="w-8 h-8 rounded-lg bg-[#0056D2] text-white font-bold flex items-center justify-center text-xs shadow-xs">
                {displayInitials}
              </div>
              <div className="hidden lg:block text-left">
                <div className="font-bold text-gray-900 dark:text-white truncate max-w-[130px] leading-tight">
                  {displayName}
                </div>
                <span className="text-[10px] text-[#0056D2] dark:text-blue-400 font-medium leading-none block capitalize">
                  {displayRole}
                </span>
              </div>
            </div>

            {/* Mobile Sign Out (Icon-Only button) */}
            <button
              type="button"
              onClick={handleSignOut}
              className="md:hidden p-2 rounded-lg text-red-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors cursor-pointer"
              title="Sign Out"
            >
              <CirclePower className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      {/* ─── Off-Canvas Navigation Sidebar Drawer & Backdrop ─── */}
      {sidebarOpen && (
        <div
          className="fixed inset-x-0 top-16 bottom-0 z-40 bg-black/50 backdrop-blur-xs transition-opacity duration-200 print:hidden"
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      <aside
        className={`fixed top-16 left-0 bottom-0 z-40 w-72 sm:w-80 max-w-[85vw] flex flex-col justify-between overflow-y-auto sidebar-scroll transition-transform duration-300 ease-in-out print:hidden ${
          isDark
            ? 'bg-[#0B132B] border-r border-blue-900/30 text-white shadow-2xl'
            : 'bg-white border-r border-gray-200 text-gray-900 shadow-2xl'
        } ${sidebarOpen ? 'translate-x-0' : '-translate-x-full pointer-events-none'}`}
      >
        <div className="p-4 space-y-6">
          {/* Section: Administration Modules */}
          <div>
            <p className="px-3 text-[11px] font-bold uppercase tracking-wider text-gray-400 dark:text-gray-500 mb-2">
              Administration Modules
            </p>
            <nav className="space-y-1">
              {navItems.map((item) => {
                const active = activeTab === item.id;
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleNavClick(item.id)}
                    className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                      active
                        ? 'bg-[#0056D2] text-white shadow-xs font-bold'
                        : isDark
                        ? 'text-gray-300 hover:bg-blue-950/60 hover:text-white'
                        : 'text-gray-700 hover:bg-gray-100 hover:text-gray-900'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <Icon className="w-4 h-4 shrink-0" />
                      <span>{item.label}</span>
                    </div>

                    {item.badge ? (
                      <span className="px-2 py-0.5 rounded-[var(--radius-control)] text-[10px] font-bold bg-amber-500 text-white animate-pulse">
                        {item.badge}
                      </span>
                    ) : item.count !== undefined ? (
                      <span
                        className={`px-2 py-0.5 rounded-[var(--radius-control)] text-[10px] font-bold ${
                          active
                            ? 'bg-white/20 text-white'
                            : isDark
                            ? 'bg-blue-950/80 text-blue-300'
                            : 'bg-gray-100 text-gray-600'
                        }`}
                      >
                        {item.count}
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </nav>
          </div>

          {/* Section: Unified Monorepo Ecosystem */}
          <div className="pt-4 border-t border-gray-100 dark:border-blue-900/30">
            <p className="px-3 text-[11px] font-bold uppercase tracking-wider text-gray-400 dark:text-gray-500 mb-2">
              Unified Ecosystem
            </p>
            <div className="space-y-1">
              <a
                href={urls.portalAdmin}
                target="_blank"
                rel="noreferrer"
                className="flex items-center justify-between px-3.5 py-2 rounded-xl text-xs font-medium text-gray-600 dark:text-gray-300 hover:bg-green-50 dark:hover:bg-green-950/30 hover:text-[#138601] dark:hover:text-green-400 transition-colors"
              >
                <div className="flex items-center gap-2.5">
                  <Shield className="w-4 h-4 text-[#138601]" />
                  <span>Portal Admin</span>
                </div>
                <ExternalLink className="w-3.5 h-3.5 opacity-60" />
              </a>

              <a
                href={urls.websiteAdmin}
                target="_blank"
                rel="noreferrer"
                className="flex items-center justify-between px-3.5 py-2 rounded-xl text-xs font-medium text-gray-600 dark:text-gray-300 hover:bg-purple-50 dark:hover:bg-purple-950/30 hover:text-purple-600 dark:hover:text-purple-400 transition-colors"
              >
                <div className="flex items-center gap-2.5">
                  <Globe className="w-4 h-4 text-purple-600" />
                  <span>Website CMS</span>
                </div>
                <ExternalLink className="w-3.5 h-3.5 opacity-60" />
              </a>

              <a
                href={urls.electraAdmin}
                target="_blank"
                rel="noreferrer"
                className="flex items-center justify-between px-3.5 py-2 rounded-xl text-xs font-medium text-gray-600 dark:text-gray-300 hover:bg-blue-50 dark:hover:bg-blue-950/30 hover:text-[#0056D2] dark:hover:text-blue-400 transition-colors"
              >
                <div className="flex items-center gap-2.5">
                  <Vote className="w-4 h-4 text-[#0056D2]" />
                  <span>ELECTRA Commission</span>
                </div>
                <ExternalLink className="w-3.5 h-3.5 opacity-60" />
              </a>

              <a
                href={urls.adminHub}
                className="flex items-center justify-between px-3.5 py-2 rounded-xl text-xs font-medium text-gray-600 dark:text-gray-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/30 hover:text-emerald-600 dark:hover:text-emerald-400 transition-colors"
              >
                <div className="flex items-center gap-2.5">
                  <Award className="w-4 h-4 text-emerald-600" />
                  <span>Central Admin Hub</span>
                </div>
                <ExternalLink className="w-3.5 h-3.5 opacity-60" />
              </a>
            </div>
          </div>
        </div>

        {/* Drawer Bottom Admin Identity & Quick Sign Out */}
        <div className="p-4 border-t border-gray-100 dark:border-blue-900/30 flex items-center justify-between">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#0056D2] text-white font-bold flex items-center justify-center text-xs shrink-0 shadow-xs">
              {displayInitials}
            </div>
            <div className="min-w-0">
              <p className="text-xs font-bold truncate text-gray-900 dark:text-white leading-tight">
                {displayName}
              </p>
              <p className="text-[10px] text-gray-500 dark:text-blue-200/60 truncate leading-tight">
                {displayEmail}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleSignOut}
            title="Sign Out"
            className="p-2 rounded-xl text-red-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors cursor-pointer"
          >
            <CirclePower className="w-4 h-4" />
          </button>
        </div>
      </aside>

      {/* ─── Main Content Canvas (md:pl-16 offsets the collapsed rail) ─── */}
      <div className="flex-1 md:pl-16 min-h-[calc(100vh-4rem)] flex flex-col">
        <main className="flex-1 w-full max-w-7xl mx-auto p-4 sm:p-6 md:p-8 space-y-6">
          {children}
        </main>
      </div>
    </div>
  );
};

export default UpskillAdminLayout;
