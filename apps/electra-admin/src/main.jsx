import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App.jsx';
import './index.css';
import { ThemeProvider } from './context/ThemeContext';
import { NacosQueryProvider } from '@nacos/state';

class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error, errorInfo) {
    console.error('Electra Admin ErrorBoundary caught:', error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24, background: '#070d16', color: '#f8fafc', fontFamily: 'sans-serif' }}>
          <div style={{ maxWidth: 420, width: '100%', padding: 24, borderRadius: 12, border: '1px solid rgba(148,163,184,0.2)', background: '#0f172a', textAlign: 'center' }}>
            <h2 style={{ fontSize: 18, fontWeight: 700, marginBottom: 8 }}>Something went wrong</h2>
            <p style={{ fontSize: 13, color: '#cbd5e1', marginBottom: 16 }}>
              An unexpected error occurred in the Electra Commission Console. Please reload the page.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              style={{ padding: '8px 16px', borderRadius: 8, background: '#0e8040', color: '#fff', border: 'none', fontWeight: 600, fontSize: 13, cursor: 'pointer' }}
            >
              Reload Console
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <ErrorBoundary>
      <ThemeProvider>
        <NacosQueryProvider>
          <App />
        </NacosQueryProvider>
      </ThemeProvider>
    </ErrorBoundary>
  </React.StrictMode>
);
