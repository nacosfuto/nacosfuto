# NACOS FUTO Database Migrations & Schemas Guide

This directory contains versioned PostgreSQL migration scripts for Supabase.

---

## 📌 Which Script Should I Run?

### 1. Brand-New Database Setup (Recommended)
If you are setting up a new Supabase project or wiping and rebuilding the database:
- **Run `supabase_schema.sql` (at repository root)** as the primary master baseline (note: `packages/supabase/src/schema.sql` is an older snapshot missing newer Electra and payment notification tables).
- Copy and paste the script into your **Supabase SQL Editor** and click **Run**.
- Immediately afterward, apply the latest security hardening migrations:
  1. `20261219_lockdown_rls_policies.sql`
  2. `20261219_revoke_anon_admin_rpcs.sql`

---

### 2. Incremental Migrations (Existing Database)
If your database is already populated and you want to apply specific version updates:

| Migration File | Date | Description |
| :--- | :--- | :--- |
| `20260903_student_id_card_system.sql` | 2026-09-03 | Creates digital ID cards and student verification schema. |
| `20260904_cloudinary_media_integration.sql` | 2026-09-04 | Media assets, Cloudinary integration tables, and policies. |
| `20260904_id_card_applications_system.sql` | 2026-09-04 | ID card application review and approval workflow tables. |
| `20260904_website_admin_auth_and_scopes.sql` | 2026-09-04 | Legacy admin auth, audit logs, and CMS roles. |
| `20260905_verified_students.sql` | 2026-09-05 | Institutional verified students table and lookup indexes. |
| `20260919_secure_registration_otp_system.sql` | 2026-09-19 | OTP verifications, verification sessions, rate limits, and recovery requests. |
| `20260920_fix_admin_scopes_schema.sql` | 2026-09-20 | Standalone migration to fix `admin_scopes` relation: adds `password_hash`, converts `id` to `TEXT`, nullifies `user_id`, and migrates `permissions` to `JSONB`. |
| `20260920_student_name_structure_and_triggers.sql` | 2026-09-20 | Normalizes student name columns and adds sync triggers. |
| `20260921_student_resource_hub_system.sql` | 2026-09-21 | Creates Resource Hub categories, tags, resources, download/view tracking, and RPCs. |
| `20261005_cms_entities_and_bachs_payments.sql` | 2026-10-05 | Adds CMS entity tables, `payments`, and `webhook_events` for Bachs integration. |
| `20261005_nacos_executives.sql` | 2026-10-05 | Creates `nacos_executives` and settings tables. |
| `20261007_student_auth_and_stepup_challenges.sql` | 2026-10-07 | Adds `student_auth`, `otp_challenges`, and `portal_admins` tables. |
| `20261012_level_by_level_id_card_renewals.sql` | 2026-10-12 | Adds level-based ID card renewal tracking. |
| `20261013_automated_payment_email_notifications.sql` | 2026-10-13 | Creates `payment_notifications` table for receipt email tracking & retries. |
| `20261014_add_profile_gender_and_fields.sql` | 2026-10-14 | Adds gender and extended bio-data columns to `profiles`. |
| `20261016_website_hero_carousel.sql` | 2026-10-16 | Creates `website_hero_slides` table for homepage carousel CMS. |
| `20261018_global_semester_synchronization.sql` | 2026-10-18 | Adds active semester context and sync RPCs. |
| `20261018_registered_courses_management.sql` | 2026-10-18 | Updates `courses` management schema and constraints. |
| `20261018_student_academic_results_management.sql` | 2026-10-18 | Adds `student_results` schema and `upsert_student_course_result` RPC. |
| `20261019_delete_election_year_cascade.sql` | 2026-10-19 | Adds `delete_election_year_cascade` RPC for election cleanup. |
| `20261117_fix_courses_and_student_results.sql` | 2026-11-17 | Fixes curriculum/results column alignment. |
| `20261218_add_student_transcript_profile_fields.sql` | 2026-12-18 | Adds transcript profile fields to `profiles`. |
| `20261218_fix_student_results_persistence.sql` | 2026-12-18 | Fixes `student_results` persistence constraints. |
| `20261219_bmas_500l_courses_and_curriculum_scoping.sql` | 2026-12-19 | Seeds 500L BMAS courses and curriculum scoping. |
| `20261219_ccmas_100l_to_400l_courses.sql` | 2026-12-19 | Seeds 100L–400L CCMAS courses. |
| `20261219_seed_course_folders_store.sql` | 2026-12-19 | Seeds initial course folder store entries. |
| `20261219_lockdown_rls_policies.sql` | 2026-12-19 | **Security Hardening:** Locks down public-read CMS/catalog tables (read-only for `anon`/`authenticated`), excludes sensitive `store_verified_roster`, `store_electra_accreditations_db`, `store_electra_votes_db`, `store_admin_notifications`, `store_upskill_creator_applications`, `store_upskill_enrollments`, and `store_electra_%_db` rows from anonymous `id_card_settings` reads, and restricts sensitive PII/auth/OTP/payment/voting tables to `service_role` only. |
| `20261219_revoke_anon_admin_rpcs.sql` | 2026-12-19 | **Security Hardening:** Revokes `EXECUTE` from `anon`, `authenticated`, and `PUBLIC` (grants `service_role` only) on `upsert_student_course_result`, `delete_election_year_cascade`, `admin_delete_student_completely`, `set_active_academic_session`, `set_active_academic_semester`, and `set_global_academic_context`. |
| `20261220_id_card_settings_versioning_and_rate_limits.sql` | 2026-12-20 | **Concurrency & Scalability:** Adds optimistic locking (`version` column + trigger + `upsert_store_with_version` atomic RPC) on `id_card_settings`, plus `api_rate_limits` table and `check_and_increment_rate_limit` atomic RPC (`service_role` only). |

> **Canonical Migration Directory:** `packages/supabase/migrations/` is the single canonical source for all new migrations. `supabase/migrations/` contains older copies kept temporarily for historical reference (do not add new files there). `supabase-migration/` contains one-off historical migration exports/backups.

---

## 🔒 Rollout Order for RLS Lockdown (Zero Admin UI Disruption)
1. Set `SESSION_SECRET`, `OTP_SALT`, `ELECTRA_OTP_SALT`, and `SUPABASE_SERVICE_ROLE_KEY` in `.env` and Vercel Environment Variables.
2. Deploy the latest `api/index.js` (scope-checked `POST /api/admin/db` + transparent browser write proxy in `packages/supabase/src/adminDbClient.js`).
3. Confirm admin dashboards can create, update, and delete from their existing UI.
4. Run `20261219_revoke_anon_admin_rpcs.sql` and `20261219_lockdown_rls_policies.sql` in the Supabase SQL Editor. *(Supabase's "destructive operations" warning is expected because the script replaces old `USING (true)` policies via `DROP POLICY IF EXISTS` → `CREATE POLICY`; no tables or rows are deleted.)*

---

## 🔒 Administrative Access Setup
For initial setup and administration:
- Administrative scopes and role permissions are provisioned in the `admin_scopes` table.
- Administrators authenticate using email and cryptographic password hashes with scope-level isolation (`super_admin`, `student_portal`, `main_website`).
- Manage and rotate administrative credentials directly in your Supabase project dashboard or via the scoped admin consoles.
