/**
 * @file scripts/dev-api.js
 * Unified Local Development API Runner for NACOS FUTO.
 *
 * Mounts the exact production Vercel serverless handler (`api/index.js`) on
 * http://127.0.0.1:3001 (or DEV_API_PORT) so all 8 Vite apps can proxy `/api`
 * to a single source of truth without duplicating middleware in vite.config.js.
 */

import http from 'node:http';
import '../packages/supabase/src/server/loadEnv.js';
import apiHandler from '../api/index.js';

const PORT = Number(process.env.DEV_API_PORT || 3001);
const HOST = process.env.DEV_API_HOST || '127.0.0.1';

const server = http.createServer(async (req, res) => {
  // Add lightweight Vercel-compatible response helpers
  if (typeof res.status !== 'function') {
    res.status = (code) => {
      res.statusCode = code;
      return res;
    };
  }
  if (typeof res.json !== 'function') {
    res.json = (payload) => {
      if (!res.headersSent) {
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
      }
      res.end(JSON.stringify(payload));
      return res;
    };
  }
  if (typeof res.send !== 'function') {
    res.send = (body) => {
      if (typeof body === 'object' && body !== null && !Buffer.isBuffer(body)) {
        return res.json(body);
      }
      res.end(body);
      return res;
    };
  }

  try {
    await apiHandler(req, res);
  } catch (err) {
    console.error('[dev-api] Unhandled error:', err);
    if (!res.headersSent) {
      res.statusCode = 500;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(JSON.stringify({ error: err?.message || 'Internal server error' }));
    }
  }
});

server.listen(PORT, HOST, () => {
  console.log(`[dev-api] NACOS FUTO unified API running at http://${HOST}:${PORT}`);
});
