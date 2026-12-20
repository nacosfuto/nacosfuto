import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

test('SEC-01: portalAuth.js removes all direct browser admin_scopes queries', () => {
  const portalAuth = read('packages/auth/src/portalAuth.js');
  assert.doesNotMatch(portalAuth, /\.from\(\s*['"]admin_scopes['"]\s*\)/);
  assert.match(portalAuth, /superAdminGetAdmins/);
  assert.match(portalAuth, /superAdminUpdateAdminPermissions/);
  assert.doesNotMatch(portalAuth, /import\s*\{\s*supabase\s*\}\s*from\s*['"]@nacos\/database['"]/);
});

test('SEC-01: adminAuth.js removes ALL direct browser admin_scopes queries and hardcoded OTP salts', () => {
  const adminAuth = read('packages/supabase/src/adminAuth.js');

  assert.doesNotMatch(adminAuth, /\.from\(\s*['"]admin_scopes['"]\s*\)/);
  assert.doesNotMatch(adminAuth, /nacos_otp_salt_2026/);
  assert.doesNotMatch(adminAuth, /candidateUnsalted/);

  for (const endpoint of [
    '/api/admin/auth/login',
    '/api/admin/auth/verify-session',
    '/api/admin/auth/forgot-password',
    '/api/admin/auth/reset-password',
    '/api/admin/auth/request-otp',
    '/api/admin/auth/verify-otp',
    '/api/admin/users',
    '/api/admin/users/status',
    '/api/admin/users/delete',
    '/api/admin/users/permissions'
  ]) {
    assert.ok(adminAuth.includes(endpoint), `adminAuth.js must use server endpoint ${endpoint}`);
  }

  assert.match(adminAuth, /credentials:\s*'include'/);
  assert.match(adminAuth, /degraded:\s*true/);
});

test('SEC-02: /api/student/db protects official and published student results from mutation', () => {
  const api = read('api/index.js');
  const studentDbBlock = api.slice(
    api.indexOf("if (route === '/api/student/db'"),
    api.indexOf("if (route.startsWith('/api/admin/payment-notifications'))")
  );
  assert.match(studentDbBlock, /extractStudentSession\(req,\s*body\)/);
  assert.match(studentDbBlock, /r\.is_official\s*=\s*false;/);
  assert.match(studentDbBlock, /r\.is_published\s*=\s*false;/);
  assert.match(studentDbBlock, /\.eq\('is_official',\s*false\)\.eq\('is_published',\s*false\)/);
});

test('SEC-04: id_card_settings public-read RLS policy uses an explicit allowlist', () => {
  const sql = read('packages/supabase/migrations/20261219_lockdown_rls_policies.sql');
  assert.match(sql, /USING\s*\(id\s+IN\s*\(/i);
  assert.doesNotMatch(sql, /USING\s*\(id\s+NOT\s+IN\s*\(/i);
  for (const sensitive of [
    'store_verified_roster',
    'store_electra_accreditations_db',
    'store_electra_votes_db',
    'store_admin_notifications',
    'store_upskill_creator_applications',
    'store_upskill_enrollments'
  ]) {
    assert.ok(!sql.includes(`''${sensitive}''`), `Sensitive store ${sensitive} must not be allowlisted`);
  }
});

test('SEC-05: NDPA /api/privacy/data-request persists requests and validates email delivery', () => {
  const api = read('api/index.js');
  const privacyBlock = api.slice(
    api.indexOf("if (route === '/api/privacy/data-request'"),
    api.indexOf("if (route.startsWith('/api/auth/student/'))")
  );
  assert.match(privacyBlock, /\.from\('privacy_data_requests'\)/);
  assert.match(privacyBlock, /const emailResult = await dispatchEmail\(/);
  assert.match(privacyBlock, /if \(!emailSent && !persistedId\)/);
  assert.match(privacyBlock, /res\.status\(502\)/);

  const migration = read('packages/supabase/migrations/20261220_privacy_data_requests.sql');
  assert.match(migration, /CREATE TABLE IF NOT EXISTS public\.privacy_data_requests/i);
  assert.match(migration, /ENABLE ROW LEVEL SECURITY/i);
  assert.match(migration, /FOR ALL TO service_role/i);
});

test('SEC-06: /api/ai/generate-curriculum enforces distributed rate limiting', () => {
  const api = read('api/index.js');
  const aiBlock = api.slice(
    api.indexOf("if (route === '/api/ai/generate-curriculum'"),
    api.indexOf("if (route === '/api/admin/students/delete'")
  );
  assert.match(aiBlock, /checkDistributedRateLimit\(/);
  assert.match(aiBlock, /ai-curriculum:/);
  assert.match(aiBlock, /res\.status\(429\)/);
});

test('SEC-07: vercel.json enforces strict script-src self without unsafe-inline', () => {
  const vercel = read('vercel.json');
  assert.match(vercel, /script-src 'self';/);
  assert.doesNotMatch(vercel, /script-src [^;]*'unsafe-inline'/);

  const electraHtml = read('apps/electra/index.html');
  assert.match(electraHtml, /<script src="\.\/theme-init\.js"><\/script>/);
  assert.ok(fs.existsSync(path.join(ROOT, 'apps/electra/public/theme-init.js')));

  const gwHtml = read('apps/portal/public/gateway-redirect.html');
  assert.match(gwHtml, /<script src="\.\/gateway-redirect\.js"><\/script>/);
  assert.ok(fs.existsSync(path.join(ROOT, 'apps/portal/public/gateway-redirect.js')));
});

test('TASK-08: apps/electra lazily loads secondary routes via React.lazy and Suspense', () => {
  const electraApp = read('apps/electra/src/App.jsx');
  assert.match(electraApp, /Suspense/);
  assert.match(electraApp, /lazy\(\(\) => import\('\.\/pages\/LiveResultsPage'\)\)/);
  assert.match(electraApp, /lazy\(\(\) => import\('\.\/pages\/VoteNowPage'\)\)/);
  assert.doesNotMatch(electraApp, /console\.log\(/);
});

test('adminDbClient proxy routes active admin and student sessions via HttpOnly cookie proxies', () => {
  const src = read('packages/supabase/src/adminDbClient.js');
  assert.match(src, /function hasActiveAdminSessionInBrowser\(\)/);
  assert.match(src, /function hasActiveStudentSessionInBrowser\(\)/);
  assert.match(src, /if \(hasAdminSession\)/);
  assert.match(src, /if \(hasStudentSession && STUDENT_PROXIED_TABLES\.has\(table\)\)/);
  assert.match(src, /credentials:\s*'include'/);
});

test('Cross-app contract: all 8 apps are harmonized on React 19, Router 7, Tailwind 4, Vite 6 with ErrorBoundary', () => {
  const apps = [
    'website',
    'website-admin',
    'portal',
    'portal-admin',
    'upskill-hub',
    'upskill-admin',
    'electra',
    'electra-admin'
  ];

  for (const app of apps) {
    const pkg = JSON.parse(read(`apps/${app}/package.json`));
    assert.match(pkg.dependencies.react, /^\^19\./, `${app} must use React 19`);
    assert.match(pkg.dependencies['react-router-dom'], /^\^7\./, `${app} must use React Router 7`);
    assert.match(pkg.devDependencies.tailwindcss || pkg.dependencies.tailwindcss, /^\^4\./, `${app} must use Tailwind v4`);
    assert.match(pkg.devDependencies.vite, /^\^6\./, `${app} must use Vite 6`);
    assert.ok(pkg.scripts.build, `${app} must define build script`);
    assert.ok(pkg.scripts.lint, `${app} must define lint script`);

    const appDir = path.join(ROOT, 'apps', app, 'src');
    const files = fs.readdirSync(appDir, { recursive: true }).filter((f) => /\.(js|jsx|ts|tsx)$/.test(String(f)));
    const hasBoundary = files.some((f) => fs.readFileSync(path.join(appDir, String(f)), 'utf8').includes('ErrorBoundary'));
    assert.ok(hasBoundary, `${app} must include an ErrorBoundary`);
  }
});
