import React, { useState, useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { MOTION_EASINGS } from '@nacos/animations';
import { 
  CirclePower, 
  Menu,
  X
} from 'lucide-react';
import electraLogo from '../assets/electra-logo.png';

export default function ElectraNavbar({ voter, onDisconnect }) {
  const location = useLocation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Auto-close mobile menu on route change
  useEffect(() => {
    setMobileMenuOpen(false);
  }, [location.pathname]);

  // Close menu on Escape key press
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') setMobileMenuOpen(false);
    };
    if (mobileMenuOpen) {
      window.addEventListener('keydown', handleKeyDown);
    }
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [mobileMenuOpen]);

  // Nav links matching the main website font size, font weight and uppercase casing
  const navLinks = [
    { label: 'HOME', path: '/' },
    { label: 'ACCREDITATION', path: '/accreditation' },
    { label: 'VOTING', path: '/vote' },
    { label: 'LIVE RESULTS', path: '/results' },
    { label: 'MANIFESTOS', path: '/manifestos' },
    { label: 'HOW TO VOTE', path: '/guidelines' },
  ];

  const isActive = (path) => {
    if (path === '/') return location.pathname === '/' || location.pathname === '/electra';
    if (path === '/accreditation') return location.pathname.startsWith('/accreditation') || location.pathname.startsWith('/electra/accreditation') || location.pathname.startsWith('/accredit');
    if (path === '/vote') return location.pathname === '/vote' || location.pathname === '/electra/vote' || location.pathname === '/ballot' || location.pathname === '/electra/ballot';
    if (path === '/guidelines') return location.pathname.startsWith('/guidelines') || location.pathname.startsWith('/how-to-vote') || location.pathname.startsWith('/electra/guidelines') || location.pathname.startsWith('/electra/how-to-vote');
    return location.pathname.startsWith(path);
  };

  return (
    <header className="sticky top-0 z-50 bg-white/95 backdrop-blur-md border-b border-gray-200 shadow-xs relative">
      <div className="site-container relative z-50 w-full h-16 sm:h-20 flex items-center justify-between">
        
        {/* Brand: Official Electra Logo */}
        <div className="flex items-center shrink-0">
          <Link to="/" className="flex items-center group py-1">
            <img 
              src={electraLogo} 
              alt="Electra NACOS FUTO" 
              className="h-10 sm:h-12 w-auto object-contain transition-transform group-hover:scale-[1.02]" 
            />
          </Link>
        </div>

        {/* Desktop Nav Links - Matching main website navbar font size and font weight */}
        <nav className="hidden lg:flex items-center gap-6 xl:gap-8">
          {navLinks.map((link) => (
            <Link
              key={link.path}
              to={link.path}
              className={`text-sm font-semibold uppercase tracking-wide transition-colors py-1 cursor-pointer ${
                isActive(link.path)
                  ? 'text-[#138601] border-b-2 border-[#138601]'
                  : 'text-slate-700 hover:text-[#138601]'
              }`}
            >
              {link.label}
            </Link>
          ))}
        </nav>

        {/* Right Action Items Strip */}
        <div className="hidden sm:flex items-center gap-4 shrink-0">
          {!voter ? (
            <Link
              to="/accreditation"
              className="px-4 py-2 rounded-[var(--radius-control)] text-xs font-bold text-white bg-[#138601] hover:bg-[#0f6c01] transition-all shadow-xs flex items-center gap-1.5"
            >
              <span>Accredit to Vote</span>
            </Link>
          ) : (
            <div className="flex items-center gap-2 pl-3 border-l border-slate-200">
              <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 px-3 py-1.5 rounded-[var(--radius-control)] text-xs font-bold text-slate-800">
                <div className="w-2 h-2 rounded-full bg-[#138601] animate-pulse" />
                <span className="font-mono">{voter.registrationNumber || voter.matricNumber || 'Accredited'}</span>
              </div>
              <button
                type="button"
                onClick={onDisconnect}
                className="p-1.5 rounded-[var(--radius-control)] text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
                title="Disconnect voter session"
              >
                <CirclePower className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>

        {/* Mobile Header Elements */}
        <div className="flex items-center gap-2 lg:hidden">
          {voter && (
            <span className="text-[11px] font-mono font-bold text-slate-800 bg-slate-50 px-2 py-1 rounded-[var(--radius-control)] border border-slate-200">
              {voter.registrationNumber || voter.matricNumber || 'Accredited'}
            </span>
          )}

          <button
            type="button"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="p-2 rounded-[var(--radius-control)] text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
            aria-label="Toggle navigation menu"
            aria-expanded={mobileMenuOpen}
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>

      </div>

      {/* ── Sub-Navbar Official Commission Notice Bar ── */}
      <div className="relative z-50 w-full bg-[#0a1b2a] text-white py-2.5 px-4 text-center text-xs sm:text-sm font-semibold tracking-wide border-t border-slate-800">
        <span>Official NACOS FUTO Independent Student Electoral Commission Ballot Platform</span>
      </div>

      {/* Mobile Drawer Menu as an Overlay (does not push down page content) */}
      <AnimatePresence>
        {mobileMenuOpen && (
          <>
            {/* Backdrop Overlay */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.18 }}
              className="fixed inset-0 bg-black/40 backdrop-blur-[2px] z-40 lg:hidden"
              onClick={() => setMobileMenuOpen(false)}
              aria-hidden="true"
            />

            {/* Floating Dropdown Overlay */}
            <motion.div
              data-lenis-prevent="true"
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.2, ease: MOTION_EASINGS.framer }}
              className="absolute top-full left-0 right-0 w-full bg-white/98 backdrop-blur-md border-b border-slate-200 px-4 pt-3 pb-6 space-y-3 shadow-2xl z-50 lg:hidden max-h-[calc(100vh-120px)] overflow-y-auto"
            >
            <nav className="space-y-1">
              {navLinks.map((link) => (
                <Link
                  key={link.path}
                  to={link.path}
                  onClick={() => setMobileMenuOpen(false)}
                  className={`flex items-center justify-between px-3 py-2.5 rounded-[var(--radius-button)] text-sm font-semibold uppercase tracking-wide transition-colors ${
                    isActive(link.path)
                      ? 'bg-slate-100 text-[#138601]'
                      : 'text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <span>{link.label}</span>
                </Link>
              ))}
            </nav>

            {voter && (
              <div className="pt-3 border-t border-slate-200 flex items-center justify-between px-3">
                <span className="text-xs text-slate-500 font-mono">Voter: {voter.registrationNumber || voter.matricNumber}</span>
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    if (onDisconnect) onDisconnect();
                  }}
                  className="text-xs text-red-600 font-bold hover:underline cursor-pointer"
                >
                  Disconnect
                </button>
              </div>
            )}
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </header>
  );
}
