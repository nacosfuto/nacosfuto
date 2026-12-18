import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './index.css';
import { NacosQueryProvider } from '@nacos/state';

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <NacosQueryProvider>
      <App />
    </NacosQueryProvider>
  </React.StrictMode>
);
