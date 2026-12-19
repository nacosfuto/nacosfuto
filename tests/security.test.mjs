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
  handleAdminDeleteStudent
} = await import('../packages/supabase/src/server/studentAuthApi.js');

const { signAdminToken, verifyAdminToken } = await import('../packages/supabase/src/server/adminAuthApi.js');
const { signElectraToken, verifyElectraToken } = await import('../packages/supabase/src/server/electraAuthApi.js');
const { verifyBachsWebhookSignature } = await import('../packages/supabase/src/server/bachs.js');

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

test('api/index.js and b2StorageDispatcher.js contain no hardcoded B2 or Cloudinary secrets', () => {
  const root = path.resolve(process.cwd());
  const apiSrc = fs.readFileSync(path.join(root, 'api/index.js'), 'utf8');
  const b2Src = fs.readFileSync(path.join(root, 'packages/supabase/src/server/b2StorageDispatcher.js'), 'utf8');
  for (const forbidden of ['00504e4d4912f750000000001', 'K005IgcedfJWsbGIXMn6tQlFhUchfNo', '97tDoNGX7I72PWGoM64hpprsgfg']) {
    assert.equal(apiSrc.includes(forbidden), false, 'Hardcoded secret found in api/index.js');
    assert.equal(b2Src.includes(forbidden), false, 'Hardcoded secret found in b2StorageDispatcher.js');
  }
});
