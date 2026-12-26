import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { ThemeProvider } from './context/ThemeContext.jsx';
import { NacosQueryProvider } from '@nacos/state';
import App, { ElectraErrorBoundary } from './App.jsx';
import './index.css';

// Mount at '/electra' only when accessed via legacy nested path; mount at '/' on subdomain or dev server
const isNestedUnderElectra = typeof window !== 'undefined' && window.location.pathname.startsWith('/electra');
const cleanBase = isNestedUnderElectra ? '/electra' : '/';

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <ElectraErrorBoundary>
      <ThemeProvider>
        <NacosQueryProvider>
          <BrowserRouter basename={cleanBase}>
            <App />
          </BrowserRouter>
        </NacosQueryProvider>
      </ThemeProvider>
    </ElectraErrorBoundary>
  </React.StrictMode>
);
