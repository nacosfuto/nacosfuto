import '../../packages/supabase/src/server/loadEnv.js';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import path from 'path';
import crypto from 'crypto';
import { handleStorageRequest } from '../../packages/supabase/src/server/b2StorageDispatcher.js';
import {
  handleAdminLogin,
  handleVerifyAdminSession,
  handleAdminForgotPassword,
  handleAdminResetPassword,
  handleAdminDeleteElection
} from '../../packages/supabase/src/server/adminAuthApi.js';

function electraAdminDevPlugin() {
  return {
    name: 'electra-admin-dev-server',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        // --- BACKBLAZE B2 RESOURCE STORAGE DEV ENDPOINTS ---
        if (
          req.url?.startsWith('/api/resource-storage') || 
          req.url?.startsWith('/api/b2-download-token') ||
          req.url?.startsWith('/api/download') ||
          req.url?.startsWith('/api/preview')
        ) {
          try {
            const rootEnv = loadEnv('development', path.resolve(__dirname, '../../'), '');
            const localEnv = loadEnv('development', process.cwd(), '');
            const env = { ...process.env, ...rootEnv, ...localEnv };
            const handled = await handleStorageRequest(req, res, env);
            if (handled) return;
          } catch (storageErr) {
            console.error('[Electra Admin Dev Storage Error]:', storageErr);
            res.statusCode = 500;
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify({ error: storageErr.message }));
            return;
          }
        }

        const reqUrlObj = new URL(req.url, 'http://localhost');
        const reqPath = reqUrlObj.pathname;

        // --- CLOUDINARY SIGNING & DELETION DEV ENDPOINTS ---
        if (reqPath === '/api/cloudinary/sign') {
          res.setHeader('Access-Control-Allow-Origin', '*');
          res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
          res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
          if (req.method === 'OPTIONS') {
            res.statusCode = 200;
            res.end();
            return;
          }
          if (req.method === 'POST') {
            const handleSign = (rawBody) => {
              try {
                const rootEnv = loadEnv('development', path.resolve(__dirname, '../../'), '');
                const localEnv = loadEnv('development', process.cwd(), '');
                const env = { ...process.env, ...rootEnv, ...localEnv };

                const data = typeof rawBody === 'object' ? rawBody : JSON.parse(rawBody || '{}');
                const cloudName = env.CLOUDINARY_CLOUD_NAME || env.VITE_CLOUDINARY_CLOUD_NAME || 'a2mmcttn';
                const apiKey = env.CLOUDINARY_API_KEY;
                const apiSecret = env.CLOUDINARY_API_SECRET;
                if (!apiKey || !apiSecret) {
                  res.statusCode = 500;
                  res.setHeader('Content-Type', 'application/json');
                  return res.end(JSON.stringify({ error: 'Cloudinary server credentials not configured.' }));
                }
                const timestamp = Math.round(Date.now() / 1000);
                const paramsToSign = {};
                if (data.folder) paramsToSign.folder = data.folder;
                if (data.public_id) paramsToSign.public_id = data.public_id;
                if (data.tags) paramsToSign.tags = Array.isArray(data.tags) ? data.tags.join(',') : data.tags;
                paramsToSign.timestamp = timestamp;
                const sorted = Object.keys(paramsToSign).sort().map(k => `${k}=${paramsToSign[k]}`).join('&');
                const signature = crypto.createHash('sha1').update(sorted + apiSecret).digest('hex');
                res.setHeader('Content-Type', 'application/json');
                res.end(JSON.stringify({
                  signature,
                  timestamp,
                  apiKey,
                  cloudName,
                  folder: paramsToSign.folder,
                  public_id: paramsToSign.public_id,
                  tags: paramsToSign.tags
                }));
              } catch (e) {
                res.statusCode = 500;
                res.setHeader('Content-Type', 'application/json');
                res.end(JSON.stringify({ error: e.message }));
              }
            };

            if (req.body && typeof req.body === 'object') {
              handleSign(req.body);
            } else {
              let body = '';
              req.on('data', chunk => { body += chunk; });
              req.on('end', () => handleSign(body));
            }
            return;
          }
        }

        if (reqPath === '/api/cloudinary/delete') {
          res.setHeader('Access-Control-Allow-Origin', '*');
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ result: 'ok' }));
          return;
        }

        // --- ELECTRA ADMIN AUTHENTICATION DEV ENDPOINTS ---
        if (req.url?.startsWith('/api/admin/auth/') || req.url?.startsWith('/api/admin/electra/')) {
          let body = '';
          req.on('data', chunk => { body += chunk; });
          req.on('end', async () => {
            try {
              const url = new URL(req.url, 'http://localhost');
              const pathname = url.pathname;
              const data = body ? JSON.parse(body || '{}') : {};
              const authHeader = req.headers.authorization || '';
              const token = authHeader.replace(/^Bearer\s+/i, '').trim() || data.token || url.searchParams.get('token');

              let result = { success: false, error: 'Endpoint not found.' };
              let status = 404;

              if (pathname === '/api/admin/auth/login' && req.method === 'POST') {
                result = await handleAdminLogin(data);
                status = result.success ? 200 : 401;
              } else if ((pathname === '/api/admin/auth/verify-session' || pathname === '/api/admin/auth/me') && (req.method === 'GET' || req.method === 'POST')) {
                result = await handleVerifyAdminSession({ token });
                status = result.valid ? 200 : 401;
              } else if (pathname === '/api/admin/auth/forgot-password' && req.method === 'POST') {
                const clientIp = req.headers['x-forwarded-for'] || req.socket?.remoteAddress || null;
                result = await handleAdminForgotPassword({ ...data, ipAddress: clientIp });
                status = result.success ? 200 : 400;
              } else if (pathname === '/api/admin/auth/reset-password' && req.method === 'POST') {
                result = await handleAdminResetPassword(data);
                status = result.success ? 200 : 400;
              } else if (pathname === '/api/admin/electra/delete-election' && req.method === 'POST') {
                const authHeader = req.headers['authorization'] || '';
                const bearer = authHeader.replace(/^Bearer\s+/i, '').trim();
                const token = bearer || data.token;
                result = await handleAdminDeleteElection({
                  token,
                  electionId: data.electionId || data.id,
                  sessionName: data.sessionName || data.session
                });
                status = result.success ? 200 : (result.error?.includes('Unauthorized') ? 403 : 400);
              }

              res.statusCode = status;
              res.setHeader('Content-Type', 'application/json');
              res.end(JSON.stringify(result));
            } catch (authErr) {
              console.error('[Electra Admin Dev Auth Error]:', authErr);
              res.statusCode = 500;
              res.setHeader('Content-Type', 'application/json');
              res.end(JSON.stringify({ error: authErr.message }));
            }
          });
          return;
        }

        next();
      });
    }
  };
}

// https://vitejs.dev/config/
export default defineConfig({
  envDir: path.resolve(__dirname, '../../'),
  base: process.env.VITE_BASE_PATH || (process.env.NODE_ENV === 'production' ? '/electra-admin/' : '/'),
  plugins: [react(), tailwindcss(), electraAdminDevPlugin()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
      '@nacos/animations': path.resolve(__dirname, '../../packages/animations/src/index.js'),
      '@nacos/auth': path.resolve(__dirname, '../../packages/auth/src/index.js'),
      '@nacos/media': path.resolve(__dirname, '../../packages/media/src/index.js'),
      '@nacos/supabase/auth': path.resolve(__dirname, '../../packages/supabase/src/auth.js'),
      '@nacos/supabase/adminAuth': path.resolve(__dirname, '../../packages/supabase/src/adminAuth.js'),
      '@nacos/supabase/electraService': path.resolve(__dirname, '../../packages/supabase/src/electraService.js'),
      '@nacos/supabase/storageService': path.resolve(__dirname, '../../packages/supabase/src/storageService.js'),
      '@nacos/supabase/studentCsvEngine': path.resolve(__dirname, '../../packages/supabase/src/studentCsvEngine.js'),
      '@nacos/supabase/verifiedStudents': path.resolve(__dirname, '../../packages/supabase/src/verifiedStudents.js'),
      '@nacos/supabase/results': path.resolve(__dirname, '../../packages/supabase/src/results.js'),
      '@nacos/supabase': path.resolve(__dirname, '../../packages/supabase/src/index.js'),
      '@nacos/database': path.resolve(__dirname, '../../packages/database/src/index.js'),
      '@nacos/config/academic': path.resolve(__dirname, '../../packages/config/academic.js'),
      '@nacos/config/electionResultsPdf': path.resolve(__dirname, '../../packages/config/electionResultsPdf.js'),
      '@nacos/config/grading': path.resolve(__dirname, '../../packages/config/grading.js'),
      '@nacos/config/idCardTemplate': path.resolve(__dirname, '../../packages/config/idCardTemplate.js'),
      '@nacos/config/urls': path.resolve(__dirname, '../../packages/config/urls.js'),
      '@nacos/config': path.resolve(__dirname, '../../packages/config/tailwind.preset.js')
    },
  },
  esbuild: {
    target: 'esnext',
  },
  optimizeDeps: {
    esbuildOptions: {
      target: 'esnext',
    },
  },
  build: {
    target: 'esnext',
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules')) return undefined;
          if (id.includes('react-dom') || id.includes('react-router') || /[/\\]node_modules[/\\]react[/\\]/.test(id)) return 'vendor-react';
          if (id.includes('@supabase')) return 'vendor-supabase';
          if (id.includes('framer-motion') || id.includes('gsap') || id.includes('lenis')) return 'vendor-motion';
          if (id.includes('lucide-react')) return 'vendor-icons';
          if (id.includes('jspdf') || id.includes('html2canvas')) return 'vendor-pdf';
          return undefined;
        },
      },
    },
  },
  server: {
    port: 5179,
    host: true,
  },
});
