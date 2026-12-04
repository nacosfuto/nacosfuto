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
  Award,
  PanelLeftClose,
  PanelLeftOpen,
  LogOut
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
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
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
    <div className="min-h-screen bg-[#F8FAFC] dark:bg-[#07101E] text-slate-900 dark:text-white flex flex-col font-sans selection:bg-[#0056D2] selection:text-white">

      {/* ─── Desktop Collapsible Sidebar ─── */}
      <aside
        className={`hidden md:flex fixed inset-y-0 left-0 flex-col border-r z-40 select-none print:hidden transition-all duration-200 ${
          sidebarCollapsed ? 'w-16' : 'w-64'
        } ${
          isDark
            ? 'bg-[#0B132B] border-blue-900/30 text-white'
            : 'bg-white border-slate-200 text-slate-900'
        }`}
        aria-label="Upskill admin navigation"
      >
        {/* Top Brand Row (h-16 border-b aligns flush with top header bar) */}
        <div className={`h-16 border-b shrink-0 flex items-center ${
          sidebarCollapsed ? 'justify-center px-2' : 'justify-between px-4'
        } ${isDark ? 'border-blue-900/30' : 'border-slate-200'}`}>
          {!sidebarCollapsed && (
            <div className="flex items-center gap-2 min-w-0">
              <img src={isDark ? fullLogoDark : fullLogoLight} alt="Upskill Hub" className="h-7 w-auto object-contain shrink-0" />
              <span className="px-1.5 py-0.5 rounded-[var(--radius-control)] border border-slate-200 dark:border-blue-800/50 text-[10px] font-semibold text-slate-500 dark:text-blue-300 uppercase tracking-wider shrink-0">
                Upskill
              </span>
            </div>
          )}
          <button
            type="button"
            onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
            title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="w-8 h-8 rounded-[var(--radius-control)] flex items-center justify-center text-slate-400 hover:text-slate-700 dark:text-blue-200/70 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/5 transition-colors cursor-pointer shrink-0"
          >
            {sidebarCollapsed ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
          </button>
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 overflow-y-auto sidebar-scroll px-3 py-3 space-y-0.5" aria-label="Upskill Admin Navigation">
          {navItems.map((item) => {
            const active = activeTab === item.id;
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavClick(item.id)}
                title={sidebarCollapsed ? item.label : undefined}
                className={`w-full flex items-center rounded-[var(--radius-control)] text-[13px] transition-colors relative group cursor-pointer ${
                  sidebarCollapsed ? 'justify-center w-10 h-10 mx-auto' : 'justify-between px-3 py-2'
                } ${
                  active
                    ? isDark
                      ? 'bg-[#0056D2]/25 text-blue-300 font-semibold'
                      : 'bg-[#0056D2]/10 text-[#0056D2] font-semibold'
                    : isDark
                    ? 'text-slate-300 hover:text-white hover:bg-white/5 font-medium'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50 font-medium'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <Icon className="w-4 h-4 shrink-0" strokeWidth={1.75} />
                  {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
                </div>
                {!sidebarCollapsed && item.count !== undefined && (
                  <span className="text-[11px] font-medium text-slate-400 dark:text-slate-500">
                    {item.count}
                  </span>
                )}
                {sidebarCollapsed && (
                  <span className="absolute left-full ml-2.5 px-2.5 py-1 rounded-[var(--radius-control)] bg-slate-900 text-white dark:bg-white dark:text-slate-900 text-xs font-medium whitespace-nowrap opacity-0 pointer-events-none group-hover:opacity-100 transition-opacity z-50 shadow-[var(--shadow-md)]">
                    {item.label}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Bottom Profile & Outlined Sign Out */}
        <div className={`p-3 border-t shrink-0 space-y-2.5 ${
          isDark ? 'border-blue-900/30' : 'border-slate-200'
        }`}>
          {!sidebarCollapsed ? (
            <>
              <div className="px-1 min-w-0">
                <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                  {displayName}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-blue-200/60 truncate">
                  {displayEmail}
                </p>
              </div>
              <button
                type="button"
                onClick={handleSignOut}
                className="w-full h-9 px-3 rounded-[var(--radius-control)] border border-slate-200 dark:border-blue-900/40 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/5 transition-colors flex items-center justify-center gap-2 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5 text-slate-500" />
                <span>Sign Out</span>
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={handleSignOut}
              title="Sign Out"
              className="w-10 h-10 mx-auto rounded-[var(--radius-control)] border border-slate-200 dark:border-blue-900/40 flex items-center justify-center text-slate-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
            </button>
          )}
        </div>
      </aside>

      {/* ─── Right Main Column (Header + Content) ─── */}
      <div className={`flex-1 flex flex-col min-w-0 transition-all duration-200 ${
        sidebarCollapsed ? 'md:pl-16' : 'md:pl-64'
      }`}>

      {/* ─── Top Header (h-16 border-b aligns flush with sidebar header) ─── */}
      <header
        className={`sticky top-0 z-30 w-full h-16 border-b print:hidden ${
          isDark
            ? 'bg-[#0B132B] border-blue-900/30 text-white'
            : 'bg-white border-slate-200 text-slate-900'
        }`}
      >
        <div className="w-full h-full flex items-center justify-between px-4 sm:px-6">
          {/* Left: Mobile Menu + Clean Console Label */}
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(!sidebarOpen)}
              className="md:hidden w-9 h-9 rounded-[var(--radius-control)] border border-slate-200 dark:border-blue-900/40 flex items-center justify-center text-slate-700 dark:text-white hover:bg-slate-50 dark:hover:bg-white/5 transition-colors cursor-pointer"
              title={sidebarOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-label={sidebarOpen ? 'Close navigation menu' : 'Open navigation menu'}
            >
              {sidebarOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            </button>

            <div className="flex items-center gap-2 text-[13px] font-medium text-slate-700 dark:text-slate-200 truncate">
              <Sparkles className="w-4 h-4 text-slate-400 dark:text-blue-400 shrink-0" strokeWidth={1.75} />
              <span className="truncate">NACOS Upskill Administration</span>
            </div>
          </div>

          {/* Right Header Actions */}
          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            {onRefresh && (
              <button
                type="button"
                onClick={onRefresh}
                disabled={isRefreshing}
                className="h-9 px-3 rounded-[var(--radius-control)] border border-slate-200 dark:border-blue-900/40 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/5 transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                title="Refresh Live Data"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin text-[#0056D2]' : 'text-slate-400'}`} />
                <span className="hidden sm:inline">Sync</span>
              </button>
            )}

            <a
              href={urls.upskillHub}
              target="_blank"
              rel="noreferrer"
              className="hidden sm:inline-flex items-center gap-1.5 h-9 px-3.5 rounded-[var(--radius-control)] border border-slate-200 dark:border-blue-900/40 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/5 transition-colors cursor-pointer"
              title="Open Public Upskill Hub"
            >
              <span>Public Hub</span>
              <ExternalLink className="w-3.5 h-3.5 text-slate-400" />
            </a>

            <button
              type="button"
              onClick={toggleTheme}
              className="w-9 h-9 rounded-[var(--radius-control)] border border-slate-200 dark:border-blue-900/40 flex items-center justify-center text-slate-600 dark:text-amber-400 hover:bg-slate-50 dark:hover:bg-white/5 transition-colors cursor-pointer"
              title={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
            >
              {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </header>

      {/* ─── Mobile Off-Canvas Navigation Sidebar Drawer ─── */}
      {sidebarOpen && (
        <div
          className="md:hidden fixed inset-0 z-40 bg-black/50 backdrop-blur-xs transition-opacity duration-200 print:hidden"
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      <aside
        className={`md:hidden fixed inset-y-0 left-0 z-50 w-72 max-w-[85vw] flex flex-col justify-between overflow-y-auto sidebar-scroll transition-transform duration-300 ease-in-out print:hidden ${
          isDark
            ? 'bg-[#0B132B] border-r border-blue-900/30 text-white shadow-2xl'
            : 'bg-white border-r border-slate-200 text-slate-900 shadow-2xl'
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

      {/* ─── Main Content Canvas ─── */}
      <div className="flex-1 min-h-[calc(100vh-4rem)] flex flex-col">
        <main className="flex-1 w-full max-w-7xl mx-auto p-4 sm:p-6 md:p-8 space-y-6">
          {children}
        </main>
      </div>
      </div>
    </div>
  );
};

export default UpskillAdminLayout;
