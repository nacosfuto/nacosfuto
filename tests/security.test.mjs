import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

process.env.SESSION_SECRET = 'test_high_entropy_secret_value_for_ci_only_1234567890';
process.env.NODE_ENV = 'production';
process.env.BACHS_WEBHOOK_SECRET = 'test_bachs_webhook_secret_only';

const {
  hashPasswordServer,
  verifyPasswordServer,
  signAuthToken,
  verifyAuthToken,
  handleAdminDeleteStudent,
  handleSensitiveActionRequest
} = await import('../packages/supabase/src/server/studentAuthApi.js');

const {
  signAdminToken,
  verifyAdminToken,
  requireSuperAdmin,
  handleAdminDeleteElection
} = await import('../packages/supabase/src/server/adminAuthApi.js');
const { signElectraToken, verifyElectraToken } = await import('../packages/supabase/src/server/electraAuthApi.js');
const { verifyBachsWebhookSignature } = await import('../packages/supabase/src/server/bachs.js');
const { canAccessLevel, getAccessibleLevels } = await import('../packages/auth/src/permissions.js');

test('hashPasswordServer generates unique per-user salts and verifies cleanly', () => {
  const h1 = hashPasswordServer('Str0ngP@ss!');
  const h2 = hashPasswordServer('Str0ngP@ss!');
  assert.notEqual(h1, h2, 'Identical passwords must produce distinct salted hashes');
  assert.equal(h1.split('$').length, 4, 'Expected pbkdf2$iters$salt$hash format');
  assert.equal(verifyPasswordServer('Str0ngP@ss!', h1), true);
  assert.equal(verifyPasswordServer('WrongPass!', h1), false);
});

test('HMAC tokens reject tampering for student, admin, and electra flows', () => {
  const studentTok = signAuthToken({ sub: 'stu-1', exp: Date.now() + 60_000 });
  assert.ok(verifyAuthToken(studentTok));
  assert.equal(verifyAuthToken(`${studentTok}x`), null);

  const { token: adminTok } = signAdminToken({ id: 'adm-1', email: 'a@b.com', role: 'super_admin', scope: 'super_admin' });
  assert.ok(verifyAdminToken(adminTok));
  assert.equal(verifyAdminToken(adminTok.replace(/\.[^.]+$/, '.invalid')), null);

  const electraTok = signElectraToken({ sub: 'v-1', purpose: 'vote', exp: Date.now() + 60_000 });
  assert.ok(verifyElectraToken(electraTok, 'vote'));
  assert.equal(verifyElectraToken(electraTok, 'other'), null);
  assert.equal(verifyElectraToken(`${electraTok}z`, 'vote'), null);
});

test('handleAdminDeleteStudent rejects unauthenticated calls', async () => {
  const res = await handleAdminDeleteStudent({ registrationNumber: '20221234567' });
  assert.equal(res.success, false);
  assert.match(res.error, /Unauthorized/i);
});

test('verifyBachsWebhookSignature rejects missing or forged signatures', () => {
  const body = JSON.stringify({ event_type: 'payment.successful', data: { reference: 'REF123' } });
  assert.equal(verifyBachsWebhookSignature(body, undefined), false);
  assert.equal(verifyBachsWebhookSignature(body, 'deadbeef'), false);
});

test('server, storageService, and vite configs contain no hardcoded B2 or Cloudinary secrets', () => {
  const root = path.resolve(process.cwd());
  const filesToScan = [
    'api/index.js',
    'packages/supabase/src/server/b2StorageDispatcher.js',
    'packages/supabase/src/storageService.js',
    'apps/website/vite.config.js',
    'apps/website-admin/vite.config.js',
    'apps/portal/vite.config.js',
    'apps/portal-admin/vite.config.js',
    'apps/electra-admin/vite.config.js'
  ];
  for (const rel of filesToScan) {
    const src = fs.readFileSync(path.join(root, rel), 'utf8');
    for (const forbidden of ['00504e4d4912f750000000001', 'K005IgcedfJWsbGIXMn6tQlFhUchfNo', '97tDoNGX7I72PWGoM64hpprsgfg']) {
      assert.equal(src.includes(forbidden), false, `Hardcoded secret found in ${rel}`);
    }
  }
});

test('requireSuperAdmin rejects unauthenticated email or dotless token fallback', async () => {
  const r1 = await requireSuperAdmin('', 'super@nacosfuto.com.ng');
  assert.equal(r1.authorized, false);
  const r2 = await requireSuperAdmin('not-a-signed-token', 'super@nacosfuto.com.ng');
  assert.equal(r2.authorized, false);
});

test('handleSensitiveActionRequest enforces valid stepToken and allowed purposes', async () => {
  const r1 = await handleSensitiveActionRequest({ registrationNumber: '20221234567', purpose: 'PASSWORD_RESET' });
  assert.equal(r1.success, false);
  assert.match(r1.error, /Forbidden/i);
  const r2 = await handleSensitiveActionRequest({ registrationNumber: '20221234567', purpose: 'PAYMENT_CONFIRMATION' });
  assert.equal(r2.success, false);
  assert.match(r2.error, /Unauthorized/i);
});

test('handleAdminDeleteElection rejects non-electoral admin scopes', async () => {
  const { token } = signAdminToken({ id: 'web-1', email: 'web@nacosfuto.com.ng', role: 'website_admin', scope: 'main_website' });
  const res = await handleAdminDeleteElection({ token, electionId: 'elec-2026' });
  assert.equal(res.success, false);
  assert.match(res.error, /Unauthorized/i);
});

test('permissions fail closed when adminSession is null', () => {
  assert.equal(canAccessLevel(null, '100'), false);
  assert.deepEqual(getAccessibleLevels(null), []);
});
