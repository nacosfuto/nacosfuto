# Architecture Decisions & Staged Modernization Roadmap

This document records key architectural decisions made during the NACOS FUTO remediation programme and defines the safe, zero-regression roadmap for structural improvements that should be executed incrementally.

---

## ADR-001: Canonical Migration Directory
- **Decision:** `packages/supabase/migrations/` is the single canonical location for all new database migrations.
- **Status:** Accepted.
- **Rationale:** Historical copies in `supabase/migrations/` and one-off exports in `supabase-migration/` caused drift and ambiguity. Leaving historical folders intact temporarily avoids breaking references while all new migrations (e.g., `20261220_id_card_settings_versioning_and_rate_limits.sql`) go strictly into `packages/supabase/migrations/`.

## ADR-002: Phased Extraction of `id_card_settings` JSON Stores
- **Decision:** Keep existing `id_card_settings` reads/writes backward-compatible while enforcing:
  1. Explicit `id IN (...)` **allowlist** for anonymous public reads (`20261219_lockdown_rls_policies.sql`).
  2. Strict server-side namespace isolation on `/api/admin/db` for **all** operations (`select`, `insert`, `upsert`, `update`, `delete`).
  3. Optimistic concurrency control (`version` column + `upsert_store_with_version` RPC) to eliminate silent lost updates.
- **Staged Extraction Order (Zero-Downtime Dual-Read/Dual-Write):**
  1. **Wave 1 (PII / Auth / High-Contention):** `store_verified_roster` → `verified_students`; `store_electra_accreditations_db` → `electra_accreditations`; `store_electra_votes_db` → `electra_votes`.
  2. **Wave 2 (Upskill & Notifications — Backfilled, Dual-Write & Read-Through Active):** `20261220_normalize_upskill_and_notifications.sql` and `20261220_backfill_normalized_from_id_card_settings.sql` establish and populate `admin_notifications`, `upskill_courses`, `upskill_topics`, `upskill_enrollments`, and `upskill_creator_applications` (registered in `api/index.js` `TABLE_SCOPES` and `adminDbClient.js` `PRIVATE_TABLES`). `upskillService.js` and `notificationService.js` prefer the normalized tables on read and dual-write on mutation (with mock `INITIAL_NOTIFICATIONS` removed).
  3. **Wave 3 (CMS):** `store_events`, `store_news`, `store_gallery`, `store_hero_slides`, `store_executives`, `store_alumni` → existing normalized CMS tables.

## ADR-003: Monolith Decomposition Plan
The largest source files combine multiple UI tabs, state management, and service calls. Refactor only behind passing tests and one vertical slice at a time:
- **Completed Slices:** `packages/supabase/src/server/apiSecurityHelpers.js` (extracted from `api/index.js`) and `packages/supabase/src/idCardStorage.js` (extracted from `packages/supabase/src/idCard.js`). Root `jsconfig.json` provides workspace `@nacos/*` path aliases for safe incremental refactoring.
- **Remaining Slices:**
1. `apps/electra-admin/src/App.jsx` (~2,809 lines) → extract tab views (`ElectionsTab`, `PositionsTab`, `CandidatesTab`, `AccreditationTab`, `ResultsTab`, `SettingsTab`).
2. `apps/portal/src/pages/IdCard.jsx` (~2,458 lines) → extract `IdCardPreview`, `IdCardApplicationForm`, `IdCardRenewalPanel`, and PDF/QR export helper.
3. `packages/supabase/src/idCard.js` (~2,298 lines) → split into `idCardSettings.js`, `idCardApplications.js`, `idCardPayments.js`, and `idCardVerification.js` with a barrel re-export.
4. `apps/upskill-admin/src/pages/UpskillAdminDashboard.jsx` (~2,091 lines) & `apps/upskill-hub/src/pages/UpskillAdminPage.jsx` (~2,060 lines) → consolidate shared admin views into a shared module after `upskill-hub` completes its `/admin` deprecation.
5. `apps/portal-admin/src/pages/PortalAdminStudents.jsx` (~2,022 lines) → extract student table, filters, bulk import modal, and action handlers.

## ADR-004: React & Tailwind Version Harmonization Strategy
- **Status:** Completed.
- **Current Versions (All 8 Apps Harmonized):**
  - **React:** `^19.0.0` across all 8 apps (`website`, `website-admin`, `portal`, `portal-admin`, `upskill-hub`, `upskill-admin`, `electra`, `electra-admin`).
  - **React Router:** `^7.18.8` across all 8 apps.
  - **Tailwind CSS:** `^4.0.15` across all 8 apps.
  - **Vite:** `^6.4.6` across all 8 apps (proxying `/api` to `http://127.0.0.1:3001` via `npm run dev:api`).
- **Verification:** Enforced continuously by `tests/audit-fixes.test.mjs` and `tests/architecture-guards.test.mjs`.

## ADR-005: Distributed Rate Limiting & PII-Scrubbed Error Reporting
- **Rate Limiting:** `checkDistributedRateLimit` in `packages/supabase/src/server/emailDispatcher.js` calls the atomic PostgreSQL RPC `check_and_increment_rate_limit` (`service_role` only) and falls back cleanly to the bounded in-memory sliding-window limiter if the migration is not yet deployed.
- **Error Reporting:** `reportServerError` in `packages/supabase/src/server/errorReporter.js` emits structured JSON logs and optionally forwards alerts to `ALERT_WEBHOOK_URL` (HTTPS only), scrubbing emails, Bearer tokens, matric numbers, and sensitive keys before emission.
