import React, { useState } from 'react';
import {
  Lock,
  Mail,
  ArrowRight,
  Eye,
  EyeOff,
  AlertCircle,
  ExternalLink
} from 'lucide-react';
import { loginPortalAdmin, getPortalAdminSession } from '@nacos/auth';
import { getAppUrls } from '@nacos/config/urls';
import electraLogo from '../assets/electra-logo.png';

export default function ElectraAdminLogin({ onLoginSuccess }) {
  const urls = getAppUrls();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');

  // Auto-continue if already authenticated with active, valid session
  React.useEffect(() => {
    try {
      const active = getPortalAdminSession();
      if (active && onLoginSuccess) {
        onLoginSuccess(active);
      }
    } catch { /* ignore */ }
  }, [onLoginSuccess]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!email.trim() || !password) {
      setError('Please provide your administrative email and password.');
      return;
    }

    setIsLoading(true);

    try {
      let res = null;
      try {
        res = await loginPortalAdmin(email.trim(), password);
      } catch (authErr) {
        console.warn('loginPortalAdmin exception:', authErr);
      }

      const session = res?.session || res?.admin;
      if (session) {
        setIsLoading(false);
        if (onLoginSuccess) {
          onLoginSuccess(session);
        }
        return;
      }

      setIsLoading(false);
      setError(res?.error || 'Invalid administrative credentials. Access restricted to authorized NACOS ISEC electoral officers.');
    } catch (err) {
      setIsLoading(false);
      setError(err.message || 'Authentication error. Please check your network connection.');
    }
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-900 flex flex-col items-center justify-center px-4 py-10 font-sans">
      <div className="w-full max-w-md space-y-6">
        {/* Centered Electra Logo */}
        <div className="flex flex-col items-center text-center">
          <img
            src={electraLogo}
            alt="Electra NACOS FUTO"
            className="h-12 sm:h-14 w-auto object-contain"
          />
        </div>

        {/* Standard Login Card */}
        <div className="bg-white border border-slate-200 rounded-[var(--radius-card)] p-6 sm:p-8 shadow-sm space-y-6">
          <div className="text-center space-y-1.5">
            <h1 className="text-xl sm:text-2xl font-extrabold font-display tracking-tight text-slate-900">
              Admin Sign In
            </h1>
            <p className="text-xs sm:text-sm text-slate-500">
              Sign in with your NACOS ISEC administrator account to manage elections.
            </p>
          </div>

          {error && (
            <div className="p-3.5 rounded-[var(--radius-button)] bg-red-50 border border-red-200 text-red-700 text-xs flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 text-red-500 shrink-0 mt-0.5" />
              <div className="leading-relaxed font-medium">{error}</div>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="electra-admin-email"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                Email Address
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="electra-admin-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="admin@nacosfuto.com.ng"
                  className="w-full pl-10 pr-3.5 py-2.5 rounded-[var(--radius-button)] bg-slate-50 border border-slate-300 text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:border-[#138601] focus:ring-2 focus:ring-[#138601]/15 transition-all"
                  autoComplete="username"
                  autoFocus
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="electra-admin-password"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                Password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="electra-admin-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="w-full pl-10 pr-10 py-2.5 rounded-[var(--radius-button)] bg-slate-50 border border-slate-300 text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:border-[#138601] focus:ring-2 focus:ring-[#138601]/15 transition-all"
                  autoComplete="current-password"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 transition-colors cursor-pointer"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={isLoading}
              className="w-full py-2.5 rounded-[var(--radius-button)] text-sm font-bold bg-[#138601] hover:bg-[#0f6c01] text-white shadow-xs transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed mt-2"
            >
              {isLoading ? (
                <>
                  <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  <span>Signing in...</span>
                </>
              ) : (
                <>
                  <span>Sign In</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </form>
        </div>

        {/* Minimal Footer Links */}
        <div className="text-center space-y-2">
          <a
            href={urls.electra}
            target="_blank"
            rel="noreferrer"
            className="text-xs font-medium text-slate-500 hover:text-[#138601] inline-flex items-center gap-1.5 transition-colors"
          >
            <span>Go to Live Voter Platform</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
          <p className="text-[11px] text-slate-400">
            &copy; {new Date().getFullYear()} NACOS FUTO Electoral Commission (ISEC)
          </p>
        </div>
      </div>
    </div>
  );
}
