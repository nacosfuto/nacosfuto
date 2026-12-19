import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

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
  const forbiddenSha256 = new Set([
    '32064363c40c6a76f01a93a6a2904870b3b8fed9552c1793dafdfa036be5c5ce',
    '04398e4435f9a1d25b409959b725518f7fd10ecfdfeba3a965fc1eb0cde0ca02',
    '1e11ad9ca980560552d783ece9b3c41d58d54ae2c877fb939f577755b9913c28'
  ]);
  for (const rel of filesToScan) {
    const src = fs.readFileSync(path.join(root, rel), 'utf8');
    const tokens = src.match(/[A-Za-z0-9_-]{20,}/g) || [];
    for (const token of tokens) {
      const digest = crypto.createHash('sha256').update(token).digest('hex');
      assert.equal(forbiddenSha256.has(digest), false, `Hardcoded secret detected in ${rel}`);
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

test('api/index.js enforces hardened security contracts (audit logs, scopes, limits, B2 env, checkout origins)', () => {
  const apiSrc = fs.readFileSync(path.join(process.cwd(), 'api/index.js'), 'utf8');
  assert.equal(apiSrc.includes('VITE_B2_KEY_ID'), false, 'VITE_B2_KEY_ID must not be used');
  assert.equal(apiSrc.includes('VITE_B2_APPLICATION_KEY'), false, 'VITE_B2_APPLICATION_KEY must not be used');
  assert.match(apiSrc, /function hasAdminScope\(/, 'hasAdminScope helper must exist');
  assert.match(apiSrc, /Audit logs are append-only/, 'admin_audit_logs must be append-only');
  assert.match(apiSrc, /MAX_REQUEST_BODY_BYTES/, 'Request body size limit must be enforced');
  assert.match(apiSrc, /isSafeInlineMimeType/, 'Inline preview MIME allowlist must exist');
  assert.match(apiSrc, /\/api\/admin\/auth\/logout/, 'Admin logout endpoint must exist');
  assert.equal(apiSrc.includes("searchParams?.get('token')"), false, 'Query-string admin token acceptance must be removed');
});

test('portal payment pages do not allow unescaped innerHTML error injection or client-side clearance fallback', () => {
  const duesSrc = fs.readFileSync(path.join(process.cwd(), 'apps/portal/src/pages/Dues.jsx'), 'utf8');
  const idCardSrc = fs.readFileSync(path.join(process.cwd(), 'apps/portal/src/pages/IdCard.jsx'), 'utf8');
  assert.equal(duesSrc.includes('await recordStudentPayment('), false, 'Dues.jsx must not call client-side recordStudentPayment');
  assert.equal(duesSrc.includes('>${data.error}</p>'), false, 'Dues.jsx must escape data.error');
  assert.equal(idCardSrc.includes('>${data.error}</p>'), false, 'IdCard.jsx must escape data.error');
});

test('b2StorageDispatcher removes VITE_ secret fallbacks and requires explicit prefix', () => {
  const b2Src = fs.readFileSync(path.join(process.cwd(), 'packages/supabase/src/server/b2StorageDispatcher.js'), 'utf8');
  assert.equal(b2Src.includes('VITE_B2_KEY_ID'), false);
  assert.equal(b2Src.includes('VITE_B2_APPLICATION_KEY'), false);
  assert.equal(b2Src.includes("fileNamePrefix: ''"), false, 'Empty bucket-wide B2 prefix must not be allowed');
});

test('bundle-dist.js fails fast on missing app dist output', () => {
  const bundleSrc = fs.readFileSync(path.join(process.cwd(), 'scripts/bundle-dist.js'), 'utf8');
  assert.match(bundleSrc, /process\.exit\(1\)/, 'bundle-dist.js must exit 1 on missing dist folders');
});

test('auth APIs enforce key separation and remove unsalted/hardcoded OTP fallbacks', () => {
  const studentSrc = fs.readFileSync(path.join(process.cwd(), 'packages/supabase/src/server/studentAuthApi.js'), 'utf8');
  const adminSrc = fs.readFileSync(path.join(process.cwd(), 'packages/supabase/src/server/adminAuthApi.js'), 'utf8');
  const electraSrc = fs.readFileSync(path.join(process.cwd(), 'packages/supabase/src/server/electraAuthApi.js'), 'utf8');
  assert.equal(studentSrc.includes('process.env.SESSION_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY'), false);
  assert.equal(electraSrc.includes('process.env.SESSION_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY'), false);
  assert.equal(studentSrc.includes('nacos_otp_salt_2026'), false);
  assert.equal(studentSrc.includes('candidateUnsalted'), false);
  assert.equal(adminSrc.includes('candidateUnsalted'), false);
});

test('api/index.js enforces id_card_settings row-level scoping, webhook text/plain challenge, and large download redirect', () => {
  const apiSrc = fs.readFileSync(path.join(process.cwd(), 'api/index.js'), 'utf8');
  assert.match(apiSrc, /isAllowedSettingsKey/, 'Row-level id_card_settings isolation must exist');
  assert.match(apiSrc, /'upskill_admin'/, 'upskill_admin must have scoped id_card_settings access');
  assert.match(apiSrc, /'electoral_admin'/, 'electoral_admin must have scoped id_card_settings access');
  assert.match(apiSrc, /text\/plain; charset=utf-8/, 'Webhook challenge echo must force text/plain');
  assert.match(apiSrc, /b2ContentDisposition:/, 'Large /api/download responses must redirect to signed B2 URL');
});

test('RLS lockdown excludes sensitive store_* blobs from public id_card_settings reads', () => {
  const rlsSrc = fs.readFileSync(path.join(process.cwd(), 'packages/supabase/migrations/20261219_lockdown_rls_policies.sql'), 'utf8');
  assert.match(rlsSrc, /USING\s*\(id\s+IN\s*\(/i);
  assert.equal(rlsSrc.includes("''store_verified_roster''"), false);
  assert.equal(rlsSrc.includes("''store_electra_accreditations_db''"), false);
  assert.equal(rlsSrc.includes("''store_electra_votes_db''"), false);
});

test('electra-admin has ErrorBoundary, upskill-hub redirects /admin, and bachs.js uses crypto.randomUUID()', () => {
  const electraMain = fs.readFileSync(path.join(process.cwd(), 'apps/electra-admin/src/main.jsx'), 'utf8');
  const upskillApp = fs.readFileSync(path.join(process.cwd(), 'apps/upskill-hub/src/App.jsx'), 'utf8');
  const bachsSrc = fs.readFileSync(path.join(process.cwd(), 'packages/supabase/src/server/bachs.js'), 'utf8');
  assert.match(electraMain, /ErrorBoundary/);
  assert.equal(upskillApp.includes('import("./pages/UpskillAdminPage")'), false);
  assert.match(bachsSrc, /crypto\.randomUUID\(\)/);
});
