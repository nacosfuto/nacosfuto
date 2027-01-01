import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { ThemeProvider } from './context/ThemeContext';
import { NacosAnimationProvider, PageTransition } from '@nacos/animations';
import UpskillAdminDashboard from './pages/UpskillAdminDashboard';

class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    console.error('Upskill Admin ErrorBoundary caught:', error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#07101e] text-white flex items-center justify-center p-6 font-sans">
          <div className="max-w-md w-full bg-[#0a172c] border border-blue-500/40 rounded-xl p-6 text-center space-y-4 shadow-lg">
            <h2 className="text-lg font-bold text-white">Something went wrong</h2>
            <p className="text-xs text-gray-300">
              {this.state.error?.message || 'An unexpected error occurred in Upskill Admin.'}
            </p>
            <button
              type="button"
              onClick={() => {
                this.setState({ hasError: false, error: null });
                window.location.reload();
              }}
              className="px-4 py-2 rounded-md bg-[#0056D2] text-white text-xs font-semibold cursor-pointer"
            >
              Reload Dashboard
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export function App() {
  const isUpskillAdminSubdomain = typeof window !== 'undefined' && /^upskill-admin\./i.test(window.location.hostname);
  const isNestedUnderUpskillAdmin =
    typeof window !== 'undefined' &&
    !isUpskillAdminSubdomain &&
    (window.location.pathname === '/upskill-admin' || window.location.pathname.startsWith('/upskill-admin/'));

  return (
    <ErrorBoundary>
      <ThemeProvider>
        <BrowserRouter basename={isNestedUnderUpskillAdmin ? '/upskill-admin' : '/'}>
          <NacosAnimationProvider portal="admin">
            <PageTransition portal="admin">
              <Routes>
                <Route path="/" element={<UpskillAdminDashboard />} />
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </PageTransition>
          </NacosAnimationProvider>
        </BrowserRouter>
      </ThemeProvider>
    </ErrorBoundary>
  );
}

export default App;
