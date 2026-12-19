# NACOS FUTO Operations, Monitoring & Disaster Recovery Runbook

This runbook documents production operations, monitoring, backup/restore procedures, environment isolation, and incident response for the NACOS FUTO digital ecosystem.

---

## 1. Environment Separation

Never point local development or staging previews at production databases or live payment keys.

| Environment | Database | Payments (Bachs) | Email (Resend) | Storage (B2 / Cloudinary) |
|---|---|---|---|---|
| **Local Dev** | Dedicated dev/local Supabase project | Sandbox API key | Test/sandbox recipient only | Dev bucket / folder prefix |
| **Staging / Preview** | Separate staging Supabase project | Sandbox API key | Test domain / allowlisted inbox | Staging bucket / folder prefix |
| **Production** | Production Supabase project (RLS locked down) | Live API key + webhook secret | Verified production domain | Production buckets |

### Required Production Environment Variables (Vercel)
- `SESSION_SECRET` (independent random 256-bit secret; required for all HMAC tokens)
- `OTP_SALT` & `ELECTRA_OTP_SALT` (separate random salts for student/admin vs. Electra OTP hashing)
- `SUPABASE_SERVICE_ROLE_KEY` (server-only — never prefix with `VITE_`)
- `VITE_SUPABASE_URL` & `VITE_SUPABASE_ANON_KEY` (public read-only client keys)
- `B2_KEY_ID`, `B2_APPLICATION_KEY`, `B2_BUCKET_ID`, `B2_BUCKET_NAME` (server-only)
- `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` (server-only secret)
- `RESEND_API_KEY`, `BACHS_API_KEY`, `BACHS_WEBHOOK_SECRET` (server-only)

---

## 2. Health Checks & Uptime Monitoring

Configure an external uptime monitor (e.g., Better Stack, UptimeRobot, or Vercel Monitoring) to probe every 1–5 minutes:

- **API Readiness:** `GET https://<prod-domain>/api/health` → expects HTTP `200` and `{"status":"ok"}`.
- **Email Service:** `GET https://<prod-domain>/api/email/health` → expects HTTP `200` and `{"status":"healthy","ready":true}`.
- **Public Surfaces:** `GET /`, `GET /portal/login`, `GET /upskill-hub`, `GET /electra`.

Alert channels should notify the Technical Lead and ICT Director immediately on 2 consecutive probe failures.

---

## 3. Error Monitoring / APM (External Integration Required)

To complete full production observability:
1. Create a Sentry project (or equivalent APM) and configure DSNs for the Vercel serverless runtime and frontend apps.
2. Add error scrubbing so student PII (matric numbers, emails, tokens, OTPs) is never sent in event payloads.
3. Configure alert thresholds for unhandled `5xx` API responses, failed payment webhooks, and elevated login/OTP failure rates.

---

## 4. Database Backup & Disaster Recovery

### Recovery Objectives (Targets)
- **RPO (Recovery Point Objective):** ≤ 24 hours (daily automated backups); ≤ 5 minutes if Supabase Point-in-Time Recovery (PITR) is enabled.
- **RTO (Recovery Time Objective):** ≤ 2 hours for full service restoration.

### Backup Procedure
1. **Primary (Supabase Automated Backups):** Enable daily automated backups (and PITR on Pro plan) in the Supabase Dashboard.
2. **Off-site Logical Snapshot (Weekly):** Export schema + data with `pg_dump` to encrypted private storage (never commit dumps to git):
   ```bash
   pg_dump --format=custom --no-owner --no-privileges "$SUPABASE_DB_URL" -f "nacosfuto_$(date +%Y%m%d).dump"
   ```
3. **Storage & Media:** Backblaze B2 versioning/lifecycle rules protect resource files; Cloudinary auto-backup protects media assets.
4. **Retention:** 30 days daily, 12 months monthly snapshots.

### Restoration Test Checklist (Run Quarterly on Staging)
1. Restore the latest snapshot into an isolated **staging** Supabase project (`pg_restore --clean --if-exists --no-owner`).
2. Run row-count sanity checks across `profiles`, `verified_students`, `payments`, `student_results`, `electra_elections`, and `id_card_settings`.
3. Confirm RLS policies are active (`SELECT tablename, rowsecurity FROM pg_tables WHERE schemaname = 'public';`).
4. Smoke-test login, ID card lookup, payment status read, and admin dashboard load against staging.
5. Record the restore duration and verify it meets the RTO target.

---

## 5. Safe Deployment & Rollback Runbook

### Pre-Deployment Gate
CI (`.github/workflows/ci.yml`) must pass on the target branch:
1. Node syntax checks (`api/index.js` + `packages/supabase/src/server/*.js`).
2. Automated test suite (`npm test`).
3. ESLint across all 8 apps (`npm run lint`).
4. Full monorepo build (`npm run build`).

### Database Migration Order
All new SQL migrations live exclusively in `packages/supabase/migrations/`.
Apply these migrations **only after** deploying the updated `api/index.js` and verifying required Vercel environment variables:
1. `20261219_revoke_anon_admin_rpcs.sql`
2. `20261219_lockdown_rls_policies.sql` (enforces explicit `id IN (...)` allowlist on `id_card_settings`)
3. `20261220_id_card_settings_versioning_and_rate_limits.sql`
4. `20261220_privacy_data_requests.sql` (NDPA 2023 request persistence)
5. `20261220_normalize_upskill_and_notifications.sql` (ADR-002 Wave 2 normalized tables)
6. `20261220_backfill_normalized_from_id_card_settings.sql` (idempotent backfill from `id_card_settings`)

### Rollback Procedure
- **Application / API:** In Vercel Dashboard → Deployments → select the previous known-good deployment → **Promote to Production** (instant rollback).
- **Database:** Prefer forward-fix migrations. For schema issues in `20261220_id_card_settings_versioning_and_rate_limits.sql`, the added `version` column and `api_rate_limits` table are strictly additive and safe to leave in place while rolling back application code.
- **Credential Compromise:** Immediately rotate `SESSION_SECRET`, `OTP_SALT`, `ELECTRA_OTP_SALT`, and affected third-party API keys in Vercel & Supabase, then redeploy.
