import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App.jsx';
import './index.css';
import { ThemeProvider } from './context/ThemeContext';
import { NacosQueryProvider } from '@nacos/state';

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <ThemeProvider>
      <NacosQueryProvider>
        <App />
      </NacosQueryProvider>
    </ThemeProvider>
  </React.StrictMode>
);
