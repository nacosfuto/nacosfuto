import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { ThemeProvider } from './context/ThemeContext';
import { NacosAnimationProvider, PageTransition } from '@nacos/animations';

import PortalAdminLogin from './pages/PortalAdminLogin';
const PortalAdminDashboard = React.lazy(() => import('./pages/PortalAdminDashboard'));
const PortalAdminStudents = React.lazy(() => import('./pages/PortalAdminStudents'));
const PortalAdminStudentProfile = React.lazy(() => import('./pages/PortalAdminStudentProfile'));
const PortalAdminDues = React.lazy(() => import('./pages/PortalAdminDues'));
const PortalAdminIdCards = React.lazy(() => import('./pages/PortalAdminIdCards'));
const PortalAdminResources = React.lazy(() => import('./pages/PortalAdminResources'));
const PortalAdminCourses = React.lazy(() => import('./pages/PortalAdminCourses'));
const PortalAdminResults = React.lazy(() => import('./pages/PortalAdminResults'));
const PortalAdminMedia = React.lazy(() => import('./pages/PortalAdminMedia'));
const PortalAdminNotices = React.lazy(() => import('./pages/PortalAdminNotices'));
const PortalAdminSettings = React.lazy(() => import('./pages/PortalAdminSettings'));
import PortalAdminProtectedRoute from './components/PortalAdminProtectedRoute';
import { initAcademicSessionSync } from '@nacos/supabase';

const LoadingFallback = () => (
  <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#f8fafc] dark:bg-[#041801] w-full min-h-[100dvh] h-full p-4 overflow-hidden">
    <div className="flex items-center justify-center p-4">
      <img
        src="https://res.cloudinary.com/a2mmcttn/image/upload/v1791451674/DICT_Synergy_Logo.png"
        alt="Loading"
        className="w-36 h-36 sm:w-44 sm:h-44 md:w-52 md:h-52 max-w-[75vw] max-h-[75vh] object-contain animate-spin select-none pointer-events-none"
        style={{ animationDuration: '3s' }}
      />
    </div>
  </div>
);

class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    console.error('Portal Admin ErrorBoundary caught:', error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#041801] text-white flex items-center justify-center p-6 font-sans">
          <div className="max-w-md w-full bg-[#083002] border border-[#138601]/40 rounded-2xl p-6 text-center space-y-4 shadow-xl">
            <div className="w-12 h-12 rounded-xl bg-red-900/40 border border-red-500/50 text-red-400 flex items-center justify-center mx-auto text-xl font-bold">
              !
            </div>
            <h2 className="text-lg font-bold text-white">Something went wrong</h2>
            <p className="text-xs text-gray-300 leading-relaxed">
              {this.state.error?.message || 'A render error occurred in the Portal Administration application.'}
            </p>
            <div className="pt-2 flex gap-3 justify-center">
              <button
                type="button"
                onClick={() => {
                  this.setState({ hasError: false, error: null });
                  window.location.reload();
                }}
                className="px-4 py-2 rounded-lg text-xs font-semibold bg-[#138601] hover:bg-[#0f6c01] text-white transition-colors cursor-pointer"
              >
                Reload Page
              </button>
              <button
                type="button"
                onClick={() => {
                  window.location.href = '/login';
                }}
                className="px-4 py-2 rounded-lg text-xs font-semibold bg-white/10 hover:bg-white/20 text-white transition-colors cursor-pointer"
              >
                Go to Login
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

function App() {
  const isPortalAdminSubdomain = typeof window !== 'undefined' && /^portal-admin\./i.test(window.location.hostname);
  const isNestedUnderPortalAdmin =
    typeof window !== 'undefined' &&
    !isPortalAdminSubdomain &&
    (window.location.pathname === '/portal-admin' || window.location.pathname.startsWith('/portal-admin/'));

  React.useEffect(() => {
    initAcademicSessionSync();
  }, []);

  return (
    <ErrorBoundary>
      <ThemeProvider>
        <BrowserRouter basename={isNestedUnderPortalAdmin ? '/portal-admin' : '/'}>
          <NacosAnimationProvider portal="admin">
          <React.Suspense fallback={<LoadingFallback />}>
          <PageTransition portal="admin">
          <Routes>
          {/* Public Administrative Authentication */}
          <Route path="/login" element={<PortalAdminLogin />} />
          <Route path="/portal-admin/login" element={<PortalAdminLogin />} />

          {/* Protected Portal Admin Operations */}
          <Route 
            path="/" 
            element={
              <PortalAdminProtectedRoute>
                <PortalAdminDashboard />
              </PortalAdminProtectedRoute>
            } 
          />
          <Route 
            path="/portal-admin" 
            element={
              <PortalAdminProtectedRoute>
                <PortalAdminDashboard />
              </PortalAdminProtectedRoute>
            } 
          />
          <Route 
            path="/dashboard" 
            element={
              <PortalAdminProtectedRoute>
                <PortalAdminDashboard />
              </PortalAdminProtectedRoute>
            } 
          />
          <Route 
            path="/portal-admin/dashboard" 
            element={
              <PortalAdminProtectedRoute>
                <PortalAdminDashboard />
              </PortalAdminProtectedRoute>
            } 
          />
          <Route 
            path="/students" 
            element={
              <PortalAdminProtectedRoute requiredPermission="student_portal.students">
                <PortalAdminStudents />
              </PortalAdminProtectedRoute>
            } 
          />
          <Route 
            path="/students/:identifier" 
            element={
              <PortalAdminProtectedRoute requiredPermission="student_portal.students">
                <PortalAdminStudentProfile />
              </PortalAdminProtectedRoute>
            } 
          />
          <Route 
            path="/courses" 
            element={
              <PortalAdminProtectedRoute requiredPermission="student_portal.view">
                <PortalAdminCourses />
              </PortalAdminProtectedRoute>
            } 
          />
          <Route 
            path="/courses/:levelSlug" 
            element={
              <PortalAdminProtectedRoute requiredPermission="student_portal.view">
                <PortalAdminCourses />
              </PortalAdminProtectedRoute>
            } 
          />
          <Route 
            path="/courses/:levelSlug/:semesterSlug" 
            element={
              <PortalAdminProtectedRoute requiredPermission="student_portal.view">
                <PortalAdminCourses />
              </PortalAdminProtectedRoute>
            } 
          />
          <Route 
            path="/courses/:levelSlug/:sessionSlug/:semesterSlug" 
            element={
              <PortalAdminProtectedRoute requiredPermission="student_portal.view">
                <PortalAdminCourses />
              </PortalAdminProtectedRoute>
            } 
          />
          <Route 
            path="/results" 
            element={
              <PortalAdminProtectedRoute requiredPermission="student_portal.results">
                <PortalAdminResults />
              </PortalAdminProtectedRoute>
            } 
          />
          <Route 
            path="/results/:matric" 
            element={
              <PortalAdminProtectedRoute requiredPermission="student_portal.results">
                <PortalAdminResults />
              </PortalAdminProtectedRoute>
            } 
          />
          <Route 
            path="/dues" 
            element={
              <PortalAdminProtectedRoute requiredPermission="student_portal.view">
                <PortalAdminDues />
              </PortalAdminProtectedRoute>
            } 
          />
          <Route 
            path="/portal-admin/dues" 
            element={
              <PortalAdminProtectedRoute requiredPermission="student_portal.view">
                <PortalAdminDues />
              </PortalAdminProtectedRoute>
            } 
          />
          <Route 
            path="/id-cards" 
            element={
              <PortalAdminProtectedRoute requiredPermission="student_portal.id_cards">
                <PortalAdminIdCards />
              </PortalAdminProtectedRoute>
            } 
          />
          <Route 
            path="/notices" 
            element={
              <PortalAdminProtectedRoute requiredPermission="student_portal.view">
                <PortalAdminNotices />
              </PortalAdminProtectedRoute>
            } 
          />
          <Route 
            path="/resources" 
            element={
              <PortalAdminProtectedRoute requiredPermission="student_portal.view">
                <PortalAdminResources />
              </PortalAdminProtectedRoute>
            } 
          />
          <Route 
            path="/media" 
            element={
              <PortalAdminProtectedRoute requiredPermission="student_portal.view">
                <PortalAdminMedia />
              </PortalAdminProtectedRoute>
            } 
          />
          <Route 
            path="/settings" 
            element={
              <PortalAdminProtectedRoute requiredPermission="student_portal.settings">
                <PortalAdminSettings />
              </PortalAdminProtectedRoute>
            } 
          />

          {/* Legacy Aliases */}
          <Route path="/admin/students" element={<Navigate to="/students" replace />} />
          <Route path="/admin/id-cards" element={<Navigate to="/id-cards" replace />} />
          <Route path="/admin/media" element={<Navigate to="/media" replace />} />

          {/* Fallback */}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
        </PageTransition>
        </React.Suspense>
        </NacosAnimationProvider>
      </BrowserRouter>
    </ThemeProvider>
    </ErrorBoundary>
  );
}

export default App;
