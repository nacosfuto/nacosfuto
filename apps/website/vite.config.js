import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { dispatchEmail } from '../../packages/supabase/src/server/emailDispatcher.js';
import { handleVerifyHackathonStudent } from '../../packages/supabase/src/server/studentAuthApi.js';
import { transformToHackathonHtml } from '../../scripts/generateHackathonHtml.js';

function hackathonHtmlPlugin() {
  return {
    name: 'hackathon-html-plugin',
    closeBundle() {
      try {
        const distDir = path.resolve(__dirname, 'dist');
        const indexPath = path.join(distDir, 'index.html');
        if (fs.existsSync(indexPath)) {
          const rawHtml = fs.readFileSync(indexPath, 'utf-8');
          const hackathonHtml = transformToHackathonHtml(rawHtml);
          fs.writeFileSync(path.join(distDir, 'hackathon.html'), hackathonHtml, 'utf-8');
          console.log('[website-vite] Generated hackathon.html in apps/website/dist');
        }
      } catch (err) {
        console.warn('[website-vite] Warning: Could not generate hackathon.html:', err.message);
      }
    }
  };
}

function cloudinaryDevPlugin() {
  return {
    name: 'cloudinary-dev-server',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        if (req.url?.startsWith('/api/hackathons/verify-student') && req.method === 'POST') {
          let body = '';
          req.on('data', chunk => { body += chunk; });
          req.on('end', async () => {
            try {
              const data = JSON.parse(body || '{}');
              const result = await handleVerifyHackathonStudent(data);
              res.setHeader('Content-Type', 'application/json');
              res.statusCode = result.success ? 200 : 400;
              res.end(JSON.stringify(result));
            } catch (e) {
              console.error('[Website Dev Hackathon Verify Student Error]:', e);
              res.statusCode = 500;
              res.setHeader('Content-Type', 'application/json');
              res.end(JSON.stringify({ error: e.message }));
            }
          });
          return;
        }

        if (req.url?.startsWith('/api/hackathons/register') && req.method === 'POST') {
          let body = '';
          req.on('data', chunk => { body += chunk; });
          req.on('end', async () => {
            try {
              const rootEnv = loadEnv('development', path.resolve(__dirname, '../../'), '');
              const localEnv = loadEnv('development', process.cwd(), '');
              const env = { ...process.env, ...rootEnv, ...localEnv };

              const data = JSON.parse(body || '{}');
              const recipient = 'ict.nacosfuto@gmail.com';

              const result = await dispatchEmail({
                type: 'hackathon_registration',
                to: recipient,
                ...data,
                replyTo: data.leadEmail || recipient
              }, env);

              if (data.leadEmail && data.leadEmail.includes('@')) {
                try {
                  await dispatchEmail({
                    type: 'hackathon_confirmation',
                    to: data.leadEmail,
                    ...data,
                    replyTo: recipient
                  }, env);
                } catch { /* applicant confirmation email is best-effort */ }
              }

              res.setHeader('Content-Type', 'application/json');
              res.end(JSON.stringify({ success: true, result }));
            } catch (e) {
              console.error('[Website Dev Hackathon Registration Error]:', e);
              res.statusCode = 500;
              res.setHeader('Content-Type', 'application/json');
              res.end(JSON.stringify({ error: e.message }));
            }
          });
          return;
        }

        if (req.url === '/api/contact' && req.method === 'POST') {
          let body = '';
          req.on('data', chunk => { body += chunk; });
          req.on('end', async () => {
            try {
              const rootEnv = loadEnv('development', path.resolve(__dirname, '../../'), '');
              const localEnv = loadEnv('development', process.cwd(), '');
              const env = { ...process.env, ...rootEnv, ...localEnv };

              const data = JSON.parse(body || '{}');
              const name = data.name || data.fullName || 'Website Visitor';
              const email = data.email || '';
              const phone = data.phone || '';
              const subject = data.subject || 'Website General Enquiry';
              const message = data.message || '';

              if (!email || !message) {
                res.statusCode = 400;
                res.setHeader('Content-Type', 'application/json');
                res.end(JSON.stringify({ success: false, error: 'Email and message are required fields' }));
                return;
              }

              const result = await dispatchEmail({
                to: 'nacosfuto.org.ng@gmail.com',
                subject: `New Website Enquiry: ${subject}`,
                replyTo: email,
                type: 'contact_enquiry',
                name,
                email,
                phone,
                message
              }, env);

              res.setHeader('Content-Type', 'application/json');
              res.end(JSON.stringify({
                success: true,
                message: 'Your enquiry has been received successfully. We will get back to you shortly.',
                result
              }));
            } catch (e) {
              console.error('[Website Dev Server Contact Error]:', e);
              res.statusCode = 500;
              res.setHeader('Content-Type', 'application/json');
              res.end(JSON.stringify({ success: false, error: e.message }));
            }
          });
          return;
        }
        if (req.url === '/api/email/send' && req.method === 'POST') {
          let body = '';
          req.on('data', chunk => { body += chunk; });
          req.on('end', async () => {
            try {
              const rootEnv = loadEnv('development', path.resolve(__dirname, '../../'), '');
              const localEnv = loadEnv('development', process.cwd(), '');
              const env = { ...process.env, ...rootEnv, ...localEnv };

              const data = JSON.parse(body || '{}');
              const result = await dispatchEmail(data, env);
              res.setHeader('Content-Type', 'application/json');
              res.end(JSON.stringify(result));
            } catch (e) {
              console.error('[Website Dev Server Email Error]:', e);
              res.statusCode = 500;
              res.setHeader('Content-Type', 'application/json');
              res.end(JSON.stringify({ error: e.message }));
            }
          });
          return;
        }
        const reqUrlObj = new URL(req.url, 'http://localhost');
        const reqPath = reqUrlObj.pathname;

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
        if (req.url === '/api/cloudinary/folders') {
          const rootEnv = loadEnv('development', path.resolve(__dirname, '../../'), '');
          const localEnv = loadEnv('development', process.cwd(), '');
          const env = { ...process.env, ...rootEnv, ...localEnv };
          const cloudName = env.CLOUDINARY_CLOUD_NAME || env.VITE_CLOUDINARY_CLOUD_NAME || 'nacos-futo';
          const apiKey = env.CLOUDINARY_API_KEY;
          const apiSecret = env.CLOUDINARY_API_SECRET;

          const canonicalFolders = [
            { path: 'nacos', name: 'Root Organization', surface: 'shared', description: 'Root NACOS media storage container' },
            { path: 'nacos/students', name: 'Student Passports & Photos', surface: 'portal', description: 'Student passport photographs for clearance and profiles' },
            { path: 'nacos/ids', name: 'Student ID Cards', surface: 'portal', description: 'Generated digital student ID card assets and archives' },
            { path: 'nacos/certificates', name: 'Certificates & Awards', surface: 'shared', description: 'Digital certificates, hackathon badges, and honors' },
            { path: 'nacos/executives', name: 'Executive Council & Staff', surface: 'website', description: 'Official portraits of executive council and department staff' },
            { path: 'nacos/yellow_pages', name: 'Yellow Pages Businesses', surface: 'website', description: 'Indigenous student business flyers, cover cards, and brand logos' },
            { path: 'nacos/events', name: 'Events & Flyers', surface: 'website', description: 'Departmental tech conferences, social mixers, and event flyers' },
            { path: 'nacos/gallery', name: 'Campus Gallery', surface: 'website', description: 'Campus life, labs, TETFUND complex, and culture gallery photos' },
            { path: 'nacos/alumni', name: 'Alumni Network', surface: 'website', description: 'Notable alumni spotlight, hall of fame, and inductee portraits' },
            { path: 'nacos/news', name: 'News & Journal', surface: 'website', description: 'Press releases, blog covers, and journal articles' },
            { path: 'nacos/homepage', name: 'Homepage & Hero', surface: 'website', description: 'Main public website hero banners and announcement imagery' },
            { path: 'nacos/general', name: 'General Branding', surface: 'shared', description: 'Departmental logos, icons, and graphic assets' }
          ];

          if (req.method === 'GET') {
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify({
              success: true,
              configured: Boolean(apiKey && apiSecret && cloudName !== 'nacos-futo'),
              cloudName,
              totalFolders: canonicalFolders.length,
              folders: canonicalFolders
            }));
            return;
          }

          if (req.method === 'POST') {
            if (!apiKey || !apiSecret || cloudName === 'nacos-futo') {
              res.setHeader('Content-Type', 'application/json');
              res.end(JSON.stringify({
                success: true,
                mode: 'simulated_local',
                message: 'Cloudinary server secrets not yet configured; folder structure cataloged locally.',
                results: canonicalFolders.map(f => ({ folder: f.path, status: 'ready', surface: f.surface, name: f.name }))
              }));
              return;
            }

            const authHeader = 'Basic ' + Buffer.from(`${apiKey}:${apiSecret}`).toString('base64');
            (async () => {
              const results = [];
              for (const folder of canonicalFolders) {
                try {
                  const createRes = await fetch(
                    `https://api.cloudinary.com/v1_1/${cloudName}/folders/${encodeURIComponent(folder.path)}`,
                    {
                      method: 'POST',
                      headers: {
                        Authorization: authHeader,
                        'Content-Type': 'application/json'
                      }
                    }
                  );
                  if (createRes.ok) {
                    results.push({ folder: folder.path, status: 'created', name: folder.name });
                  } else if (createRes.status === 409) {
                    results.push({ folder: folder.path, status: 'already_exists', name: folder.name });
                  } else {
                    results.push({ folder: folder.path, status: 'auto_managed', name: folder.name });
                  }
                } catch (err) {
                  results.push({ folder: folder.path, status: 'auto_managed', error: err.message });
                }
              }
              res.setHeader('Content-Type', 'application/json');
              res.end(JSON.stringify({
                success: true,
                mode: 'live_cloudinary',
                cloudName,
                totalFolders: canonicalFolders.length,
                results
              }));
            })().catch(e => {
              res.statusCode = 500;
              res.end(JSON.stringify({ error: e.message }));
            });
            return;
          }
        }
        next();
      });
    }
  };
}

// https://vite.dev/config/
export default defineConfig({
  envDir: path.resolve(__dirname, '../../'),
  plugins: [
    tailwindcss(),
    react(),
    cloudinaryDevPlugin(),
    hackathonHtmlPlugin()
  ],
  resolve: {
    alias: {
      '@nacos/animations': path.resolve(__dirname, '../../packages/animations/src/index.js'),
      '@nacos/media': path.resolve(__dirname, '../../packages/media/src/index.js'),
      '@nacos/supabase/adminAuth': path.resolve(__dirname, '../../packages/supabase/src/adminAuth.js'),
      '@nacos/supabase/idCard': path.resolve(__dirname, '../../packages/supabase/src/idCard.js'),
      '@nacos/supabase/auth': path.resolve(__dirname, '../../packages/supabase/src/auth.js'),
      '@nacos/supabase/media': path.resolve(__dirname, '../../packages/supabase/src/media.js'),
      '@nacos/supabase/academicProgressionService': path.resolve(__dirname, '../../packages/supabase/src/academicProgressionService.js'),
      '@nacos/supabase/results': path.resolve(__dirname, '../../packages/supabase/src/results.js'),
      '@nacos/supabase': path.resolve(__dirname, '../../packages/supabase/src/index.js'),
      '@nacos/ui': path.resolve(__dirname, '../../packages/ui/src/index.js'),
      '@nacos/types': path.resolve(__dirname, '../../packages/types/src/index.js'),
      '@nacos/config/academic': path.resolve(__dirname, '../../packages/config/academic.js'),
      '@nacos/config/grading': path.resolve(__dirname, '../../packages/config/grading.js'),
      '@nacos/config/idCardTemplate': path.resolve(__dirname, '../../packages/config/idCardTemplate.js'),
      '@nacos/config/seo': path.resolve(__dirname, '../../packages/config/seo.js'),
      '@nacos/config/urls': path.resolve(__dirname, '../../packages/config/urls.js'),
      '@nacos/config': path.resolve(__dirname, '../../packages/config/tailwind.preset.js')
    }
  },
  server: {
    proxy: {
      '/api': {
        target: 'http://localhost:5000', // Your backend server
        changeOrigin: true,
      },
    },
  },
  esbuild: {
    target: 'esnext'
  },
  optimizeDeps: {
    esbuildOptions: {
      target: 'esnext'
    },
    // Explicitly exclude backend modules
    exclude: [
      'bcrypt',
      'jsonwebtoken',
      'crypto',
      'fs',       // Node.js file system
      'path',     // Node.js path module
      'express',  // Backend framework
      'mysql',   // Database (if used)
      'mysql2/promise',
      'dotenv'
    ],
  },
  build: {
    target: 'esnext',
    // Ensure Vite doesn't try to bundle backend files
    rollupOptions: {
      external: [
        /^backend\/.*/, // Ignores everything in /backend
      ],
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules')) return undefined;
          if (id.includes('react-dom') || id.includes('react-router') || /[/\\]node_modules[/\\]react[/\\]/.test(id)) return 'vendor-react';
          if (id.includes('@supabase')) return 'vendor-supabase';
          if (id.includes('framer-motion') || id.includes('gsap') || id.includes('lenis')) return 'vendor-motion';
          if (id.includes('lucide-react')) return 'vendor-icons';
          return undefined;
        },
      },
    },
  },
});