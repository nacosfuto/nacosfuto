import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  checkServerEmailRateLimit,
  checkDistributedRateLimit,
  recordServerEmailRequest
} from '../packages/supabase/src/server/emailDispatcher.js';
import {
  scrubPiiString,
  scrubPiiObject,
  buildErrorEvent
} from '../packages/supabase/src/server/errorReporter.js';
import { timingSafeEqualStr } from '../packages/supabase/src/server/studentAuthApi.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

function readRepoFile(relPath) {
  return fs.readFileSync(path.join(rootDir, relPath), 'utf8');
}

test('rate limiter allows first request and enforces cooldown per email/IP', () => {
  const uniqueEmail = `ratelimit-test-${Date.now()}@example.com`;
  const uniqueIp = `203.0.113.${Math.floor(Math.random() * 200) + 1}`;

  const first = checkServerEmailRateLimit({ email: uniqueEmail, ip: uniqueIp });
  assert.equal(first.allowed, true);
  assert.equal(first.retryAfterSeconds, 0);

  recordServerEmailRequest({ email: uniqueEmail, ip: uniqueIp });

  const immediateRetry = checkServerEmailRateLimit({ email: uniqueEmail, ip: uniqueIp });
  assert.equal(immediateRetry.allowed, false);
  assert.ok(immediateRetry.retryAfterSeconds > 0, 'Expected positive retryAfterSeconds');

  // Unrelated email + IP must not be blocked
  const other = checkServerEmailRateLimit({ email: `other-${Date.now()}@example.com`, ip: '198.51.100.42' });
  assert.equal(other.allowed, true);
});

test('rate limiter extracts first IP from x-forwarded-for chains', () => {
  const emailA = `xff-a-${Date.now()}@example.com`;
  const emailB = `xff-b-${Date.now()}@example.com`;
  const sharedClientIp = `198.51.100.${Math.floor(Math.random() * 200) + 1}`;

  recordServerEmailRequest({ email: emailA, ip: `${sharedClientIp}, 10.0.0.1` });
  const blockedSameIp = checkServerEmailRateLimit({ email: emailB, ip: `${sharedClientIp}, 10.0.0.2` });
  assert.equal(blockedSameIp.allowed, false);
});

test('timingSafeEqualStr handles matches, mismatches, and length differences', () => {
  assert.equal(timingSafeEqualStr('abc123', 'abc123'), true);
  assert.equal(timingSafeEqualStr('abc123', 'abc124'), false);
  assert.equal(timingSafeEqualStr('short', 'much-longer-string'), false);
});

test('api/index.js exposes /api/health, streams downloads, and scopes id_card_settings SELECT', () => {
  const apiSrc = readRepoFile('api/index.js');

  assert.match(apiSrc, /route === '\/api\/health' && method === 'GET'/);
  assert.match(apiSrc, /Readable\.fromWeb\(b2Res\.body\)/);
  assert.match(apiSrc, /action === 'update' \|\| action === 'delete' \|\| action === 'select'/);
  for (const key of [
    'store_hero_slides',
    'store_homepage_cms',
    'store_executives',
    'store_executives_settings',
    'store_notices'
  ]) {
    assert.ok(apiSrc.includes(`'${key}'`), `Expected ${key} in cmsAllowed`);
  }
});

test('RLS lockdown and concurrency migrations enforce security and locking invariants', () => {
  const rlsSql = readRepoFile('packages/supabase/migrations/20261219_lockdown_rls_policies.sql');
  assert.match(rlsSql, /USING\s*\(id\s+IN\s*\(/i, 'Expected explicit allowlist for public id_card_settings read');
  for (const sensitiveKey of [
    'store_verified_roster',
    'store_electra_accreditations_db',
    'store_electra_votes_db',
    'store_admin_notifications',
    'store_upskill_creator_applications',
    'store_upskill_enrollments'
  ]) {
    assert.ok(!rlsSql.includes(`''${sensitiveKey}''`), `Expected ${sensitiveKey} excluded from public id_card_settings allowlist`);
  }

  const occSql = readRepoFile('packages/supabase/migrations/20261220_id_card_settings_versioning_and_rate_limits.sql');
  assert.match(occSql, /ADD COLUMN IF NOT EXISTS version INTEGER/i);
  assert.match(occSql, /upsert_store_with_version/);
  assert.match(occSql, /FOR UPDATE/);
  assert.match(occSql, /CREATE TABLE IF NOT EXISTS public\.api_rate_limits/i);
  assert.match(occSql, /check_and_increment_rate_limit/);
  assert.match(occSql, /REVOKE ALL ON FUNCTION public\.upsert_store_with_version.*FROM PUBLIC, anon, authenticated/i);
  assert.match(occSql, /REVOKE ALL ON FUNCTION public\.check_and_increment_rate_limit.*FROM PUBLIC, anon, authenticated/i);
});

test('all 8 apps have html lang/title, eslint configs, and bundle splitting', () => {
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
    const html = readRepoFile(`apps/${app}/index.html`);
    assert.match(html, /<html[^>]+lang=/i, `apps/${app}/index.html missing lang attribute`);
    assert.match(html, /<title>[^<]+<\/title>/i, `apps/${app}/index.html missing <title>`);
    assert.ok(
      fs.existsSync(path.join(rootDir, `apps/${app}/eslint.config.js`)),
      `apps/${app}/eslint.config.js missing`
    );
    const viteCfg = readRepoFile(`apps/${app}/vite.config.js`);
    assert.match(viteCfg, /manualChunks/, `apps/${app}/vite.config.js missing manualChunks`);
  }
});

test('errorReporter scrubs emails, Bearer tokens, matric IDs, and sensitive keys', () => {
  const raw = 'Failed for student@futo.edu.ng reg 20211234567 with Bearer eyJhbGciOiJIUzI1NiJ9.abc.def';
  const scrubbed = scrubPiiString(raw);
  assert.doesNotMatch(scrubbed, /student@futo\.edu\.ng/);
  assert.doesNotMatch(scrubbed, /20211234567/);
  assert.doesNotMatch(scrubbed, /eyJhbGciOiJIUzI1NiJ9/);
  assert.match(scrubbed, /\[EMAIL_REDACTED\]/);
  assert.match(scrubbed, /\[ID_REDACTED\]/);
  assert.match(scrubbed, /Bearer \[REDACTED\]/);

  const obj = scrubPiiObject({
    password: 'super-secret-password',
    otpCode: '123456',
    authorization: 'Bearer tok_xyz',
    nested: { email: 'alice@example.com', safeField: 'ok' }
  });
  assert.equal(obj.password, '[REDACTED]');
  assert.equal(obj.otpCode, '[REDACTED]');
  assert.equal(obj.authorization, '[REDACTED]');
  assert.equal(obj.nested.email, '[REDACTED]');
  assert.equal(obj.nested.safeField, 'ok');

  const event = buildErrorEvent({
    error: new Error('DB error for bob@example.com'),
    route: '/api/payments/create-checkout',
    method: 'POST',
    statusCode: 500
  });
  assert.equal(event.level, 'error');
  assert.doesNotMatch(event.message, /bob@example\.com/);
});

test('checkDistributedRateLimit uses RPC when available and falls back safely on error', async () => {
  const blockedClient = {
    async rpc() {
      return { data: { allowed: false, retry_after_seconds: 120 }, error: null };
    }
  };
  const blockedRes = await checkDistributedRateLimit({
    email: `rpc-block-${Date.now()}@example.com`,
    ip: '203.0.113.99',
    supabaseClient: blockedClient
  });
  assert.equal(blockedRes.allowed, false);
  assert.equal(blockedRes.source, 'distributed');
  assert.equal(blockedRes.retryAfterSeconds, 120);

  const allowedClient = {
    async rpc() {
      return { data: { allowed: true, retry_after_seconds: 0 }, error: null };
    }
  };
  const allowedRes = await checkDistributedRateLimit({
    email: `rpc-ok-${Date.now()}@example.com`,
    ip: '203.0.113.100',
    supabaseClient: allowedClient
  });
  assert.equal(allowedRes.allowed, true);
  assert.equal(allowedRes.source, 'distributed');

  const failingClient = {
    async rpc() {
      return { data: null, error: { message: 'function does not exist' } };
    }
  };
  const fallbackRes = await checkDistributedRateLimit({
    email: `rpc-fallback-${Date.now()}@example.com`,
    ip: '203.0.113.101',
    supabaseClient: failingClient
  });
  assert.equal(fallbackRes.allowed, true);
});

test('AdminMedia.jsx removes broken _deleteMedia import and ADR doc exists', () => {
  const adminMedia = readRepoFile('apps/website-admin/src/pages/AdminMedia.jsx');
  assert.doesNotMatch(adminMedia, /\b_deleteMedia\b/);
  assert.ok(fs.existsSync(path.join(rootDir, 'docs/ARCHITECTURE_DECISIONS.md')));
});

test('server modules contain zero eval() or new Function() calls', () => {
  const files = [
    'api/index.js',
    ...fs.readdirSync(path.join(rootDir, 'packages/supabase/src/server'))
      .filter(f => f.endsWith('.js'))
      .map(f => `packages/supabase/src/server/${f}`)
  ];

  for (const rel of files) {
    const src = readRepoFile(rel);
    assert.doesNotMatch(src, /\beval\s*\(/, `eval() found in ${rel}`);
    assert.doesNotMatch(src, /\bnew\s+Function\s*\(/, `new Function() found in ${rel}`);
  }
});
