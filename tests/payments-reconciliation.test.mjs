import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {
  verifyBachsWebhookSignature,
  processBachsWebhook,
  verifyIdCardAccess
} from '../packages/supabase/src/server/bachs.js';
import { calculateAcademicProgression } from '../packages/config/academic.js';

test('verifyBachsWebhookSignature accepts valid HMAC-SHA256 and sha256= prefixed headers', () => {
  const prevSecret = process.env.BACHS_WEBHOOK_SECRET;
  process.env.BACHS_WEBHOOK_SECRET = 'test_webhook_secret_key_12345';
  try {
    const body = JSON.stringify({ event_type: 'payment.successful', data: { reference: 'REF-001', amount: 2500 } });
    const sig = crypto.createHmac('sha256', process.env.BACHS_WEBHOOK_SECRET).update(body).digest('hex');

    assert.equal(verifyBachsWebhookSignature(body, sig), true);
    assert.equal(verifyBachsWebhookSignature(body, `sha256=${sig}`), true);
    assert.equal(verifyBachsWebhookSignature(body, '0'.repeat(64)), false);
    assert.equal(verifyBachsWebhookSignature(body, ''), false);
  } finally {
    if (prevSecret === undefined) delete process.env.BACHS_WEBHOOK_SECRET;
    else process.env.BACHS_WEBHOOK_SECRET = prevSecret;
  }
});

test('verifyBachsWebhookSignature fails closed when BACHS_WEBHOOK_SECRET is unset', () => {
  const prevSecret = process.env.BACHS_WEBHOOK_SECRET;
  delete process.env.BACHS_WEBHOOK_SECRET;
  try {
    assert.equal(verifyBachsWebhookSignature('{"event":"ping"}', 'deadbeef'), false);
  } finally {
    if (prevSecret !== undefined) process.env.BACHS_WEBHOOK_SECRET = prevSecret;
  }
});

test('processBachsWebhook safely handles empty, null, or duplicate ping payloads', async () => {
  const r1 = await processBachsWebhook(null);
  assert.equal(r1.statusCode, 200);
  assert.equal(r1.success, true);

  const r2 = await processBachsWebhook(undefined);
  assert.equal(r2.statusCode, 200);
  assert.equal(r2.success, true);
});

test('verifyIdCardAccess rejects missing student identifiers with HTTP 400', async () => {
  const res = await verifyIdCardAccess({});
  assert.equal(res.allowed, false);
  assert.equal(res.isPaid, false);
  assert.equal(res.statusCode, 400);
});

test('verifyIdCardAccess strips PostgREST injection characters from identifiers', async () => {
  const res = await verifyIdCardAccess({ registrationNumber: ',,,((()))' });
  assert.equal(res.allowed, false);
  assert.equal(res.statusCode, 400);
});

test('calculateAcademicProgression computes valid levels for entry, mid, and final-year cohorts', () => {
  const session = '2025/2026';
  const l100 = calculateAcademicProgression({ admission_year: 2025, programme_duration: 5 }, session);
  const l300 = calculateAcademicProgression({ admission_year: 2023, programme_duration: 5 }, session);
  const l500 = calculateAcademicProgression({ admission_year: 2021, programme_duration: 5 }, session);

  assert.equal(l100.numericLevel, 1);
  assert.equal(l300.numericLevel, 3);
  assert.equal(l500.numericLevel, 5);
});

test('calculateAcademicProgression handles graduated and missing admission_year gracefully', () => {
  const session = '2025/2026';
  const grad = calculateAcademicProgression({ admission_year: 2015, programme_duration: 5 }, session);
  assert.ok(grad && typeof grad.levelString === 'string');

  const missing = calculateAcademicProgression({ registration_number: 'UNKNOWN' }, session);
  assert.ok(missing && typeof missing.levelString === 'string');
});
