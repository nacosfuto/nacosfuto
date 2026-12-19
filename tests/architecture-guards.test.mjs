import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  isSafeColumnList,
  sanitizeStorageKey,
  isSafeInlineMimeType,
  isAllowedOrigin
} from '../packages/supabase/src/server/apiSecurityHelpers.js';

const ROOT = process.cwd();
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

test('SEC-03: isSafeColumnList blocks wildcards, embedding, and credential fields', () => {
  assert.equal(isSafeColumnList('id, full_name, email'), true);
  assert.equal(isSafeColumnList('*'), false);
  assert.equal(isSafeColumnList('id, *'), false);
  assert.equal(isSafeColumnList('id, profiles(email)'), false);
  assert.equal(isSafeColumnList('id, password_hash'), false);
  assert.equal(isSafeColumnList('id, password_salt'), false);
  assert.equal(isSafeColumnList(''), false);
  assert.equal(isSafeColumnList(null), false);
});

test('apiSecurityHelpers: sanitizeStorageKey, isSafeInlineMimeType, and isAllowedOrigin behave safely', () => {
  assert.equal(sanitizeStorageKey('/courses/cs101/notes.pdf'), 'courses/cs101/notes.pdf');
  assert.equal(sanitizeStorageKey('../etc/passwd'), null);
  assert.equal(sanitizeStorageKey('courses\\secret.pdf'), null);
  assert.equal(sanitizeStorageKey('file\0.pdf'), null);

  assert.equal(isSafeInlineMimeType('application/pdf'), true);
  assert.equal(isSafeInlineMimeType('image/png; charset=utf-8'), true);
  assert.equal(isSafeInlineMimeType('text/html'), false);
  assert.equal(isSafeInlineMimeType('image/svg+xml'), false);

  assert.equal(isAllowedOrigin('https://nacosfuto.com.ng'), true);
  assert.equal(isAllowedOrigin('https://portal.nacosfuto.com.ng'), true);
  assert.equal(isAllowedOrigin('https://evil.example.com'), false);
});

test('Client/server boundary: zero apps/*/src files import packages/supabase server modules', () => {
  const appsDir = path.join(ROOT, 'apps');
  const apps = fs.readdirSync(appsDir);
  for (const app of apps) {
    const srcDir = path.join(appsDir, app, 'src');
    if (!fs.existsSync(srcDir)) continue;
    const files = fs.readdirSync(srcDir, { recursive: true }).filter((f) => /\.(js|jsx|ts|tsx)$/.test(String(f)));
    for (const file of files) {
      const content = fs.readFileSync(path.join(srcDir, String(file)), 'utf8');
      assert.doesNotMatch(
        content,
        /supabase\/src\/server|@nacos\/supabase\/server/,
        `Server-only module leaked into ${app}/src/${file}`
      );
    }
  }
});

test('Unified dev API runner, jsconfig path aliases, and normalized ADR-002 migration exist', () => {
  const pkg = JSON.parse(read('package.json'));
  assert.equal(pkg.scripts['dev:api'], 'node scripts/dev-api.js');

  const devApi = read('scripts/dev-api.js');
  assert.match(devApi, /import apiHandler from '\.\.\/api\/index\.js'/);

  const jsconfig = JSON.parse(read('jsconfig.json'));
  assert.ok(jsconfig.compilerOptions.paths['@nacos/supabase']);
  assert.ok(jsconfig.compilerOptions.paths['@nacos/config/*']);

  const sql = read('packages/supabase/migrations/20261220_normalize_upskill_and_notifications.sql');
  for (const tbl of [
    'admin_notifications',
    'upskill_courses',
    'upskill_topics',
    'upskill_enrollments',
    'upskill_creator_applications'
  ]) {
    assert.match(sql, new RegExp(`CREATE TABLE IF NOT EXISTS public\\.${tbl}`, 'i'));
    assert.match(sql, new RegExp(`ALTER TABLE public\\.${tbl} ENABLE ROW LEVEL SECURITY`, 'i'));
  }
});

test('All 8 apps proxy /api to unified dev-api server with zero inline duplicated middleware', () => {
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
    const cfg = read(`apps/${app}/vite.config.js`);
    assert.match(cfg, /target:\s*'http:\/\/127\.0\.0\.1:3001'/, `${app}/vite.config.js must proxy /api to 127.0.0.1:3001`);
    assert.doesNotMatch(cfg, /cloudinaryDevPlugin|electraDevApiPlugin|electraAdminDevPlugin/, `${app}/vite.config.js must not duplicate dev middleware`);
    assert.doesNotMatch(cfg, /packages\/supabase\/src\/server/, `${app}/vite.config.js must not import server modules directly`);
  }
});

test('ADR-002 dual-write mirrors and zero hardcoded notifications are wired', () => {
  const notif = read('packages/supabase/src/notificationService.js');
  assert.match(notif, /const INITIAL_NOTIFICATIONS = \[\];/);
  assert.match(notif, /\.from\('admin_notifications'\)/);

  const upskill = read('packages/supabase/src/upskillService.js');
  assert.match(upskill, /dualWriteNormalizedUpskill/);
  for (const tbl of ['upskill_courses', 'upskill_topics', 'upskill_enrollments', 'upskill_creator_applications']) {
    assert.ok(upskill.includes(`'${tbl}'`), `upskillService must dual-write to ${tbl}`);
  }

  const idCard = read('packages/supabase/src/idCard.js');
  assert.match(idCard, /from '\.\/idCardStorage\.js'/);
});

test('PDF generators lazy-load jspdf/jspdf-autotable and ADR-004 reflects React 19 / TW v4 completion', () => {
  for (const rel of ['apps/portal/src/utils/generateAcademicRecordPdf.js', 'packages/config/electionResultsPdf.js']) {
    const src = read(rel);
    assert.doesNotMatch(src, /^import jsPDF from 'jspdf'/m, `${rel} must not statically import jspdf`);
    assert.match(src, /import\('jspdf'\)/, `${rel} must dynamically import jspdf`);
  }

  const adr = read('docs/ARCHITECTURE_DECISIONS.md');
  assert.match(adr, /ADR-004: React & Tailwind Version Harmonization Strategy/);
  assert.match(adr, /Status:\*\* Completed\./);
});
