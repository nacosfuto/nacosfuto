# Legacy Migrations Directory (Deprecated)

Per **ADR-001** (`docs/ARCHITECTURE_DECISIONS.md`), **`packages/supabase/migrations/`** is the **single canonical location** for all database migrations.

Do **not** add new SQL migrations to `supabase/migrations/`. Files here are retained strictly as historical archive references:
- `20261008_academic_progression_system.sql` (historical)
- `20261008_payments_academic_session_integration.sql` (historical)
- `20261012_production_admin_auth_system.sql` (historical)
- `20261018_*` and `20261117_*` (superseded copies; canonical versions live in `packages/supabase/migrations/`)
