# NACOS FUTO Monorepo Platform

> **One Repository. Eight Dedicated Applications. Ten Shared Packages. Unified Serverless API.**

Welcome to the official digital ecosystem for the **Nigeria Association of Computing Students (NACOS), Federal University of Technology, Owerri (FUTO) Chapter**.

---

## 🏛️ Monorepo Architecture Overview

```text
nacosfuto/
│
├── apps/
│   ├── website/                      # Main Public-Facing Website (29+ informational & student resource routes)
│   │   ├── src/pages/                # About, Academics, Admissions, Events, Faculty, YellowPages...
│   │   └── src/components/           # DesktopNav, MobileNav, Footer, ThemeContext...
│   │
│   ├── portal/                       # Authenticated Student Academic Portal & Dashboard
│   │   ├── src/pages/Login.jsx       # Student Login + Direct Matric/Email Auth
│   │   ├── src/pages/Register.jsx    # Secure 2FA Student Registration with OTP (SMS/Email)
│   │   ├── src/pages/Dashboard.jsx   # Student Dashboard (Overview, Dynamic Level, Notices)
│   │   ├── src/pages/Results.jsx     # Result Checker (Semester GPA & CGPA Calculator)
│   │   ├── src/pages/Dues.jsx        # Departmental Dues Clearance & Official Digital Receipt
│   │   ├── src/pages/Courses.jsx     # Course Registration & Past Questions Repository
│   │   ├── src/pages/Profile.jsx     # Student Bio-Data & Cryptographic Digital ID E-Card
│   │   └── src/pages/Hackathon*.jsx  # BUILDX NACOS Hackathon Hub & Team Registration
│   │
│   ├── website-admin/                # Dedicated Website CMS & Public Relations Admin
│   │   ├── src/pages/AdminDashboard  # Analytics, Content Overview, Quick Actions
│   │   ├── src/pages/AdminNews.jsx   # Departmental Announcements & News Publishing
│   │   ├── src/pages/AdminEvents.jsx # Events & Hackathons Management
│   │   ├── src/pages/AdminGallery    # Campus Gallery Media Management
│   │   ├── src/pages/AdminMedia.jsx  # Cloudinary Media Assets Library
│   │   └── src/pages/AdminUsers.jsx  # Scoped Administrative Role Assignment
│   │
│   ├── portal-admin/                 # Dedicated Student Portal Operations Admin
│   │   ├── src/pages/PortalAdminDash # Portal Verification & Metric Overview
│   │   ├── src/pages/PortalAdminStu* # Student Registry & Academic Record Auditing
│   │   ├── src/pages/PortalAdminId*  # Digital Student ID Application Reviews & Approvals
│   │   └── src/pages/PortalAdminSet* # Academic Session & System Settings
│   │
│   ├── upskill-hub/                  # Interactive Peer Learning, Workshops & Courses
│   │   ├── src/pages/CoursesPage.jsx # Technical Skill Tracks & Cohorts
│   │   └── src/pages/Workshops*.jsx  # Live Student Developer Masterclasses
│   │
│   ├── upskill-admin/                # Upskill Hub Admin Console (Courses, Lessons, Workshops)
│   │
│   ├── electra/                      # Electra E-Voting & Election Transparency Portal
│   │
│   └── electra-admin/                # Electra Commission Admin Console
│
├── packages/
│   ├── animations/                   # Centralized Lenis, GSAP ScrollTrigger & Framer Motion
│   ├── auth/                         # Shared Scoped Authentication & Role-Based Permissions
│   ├── config/                       # Central Academic Calendar, SEO & Styling Tokens
│   ├── database/                     # Supabase Client Wrapper
│   ├── media/                        # Cloudinary Asset Integration & Management
│   ├── state/                        # TanStack Query Provider, Query Keys & Zustand Stores
│   ├── supabase/                     # Supabase Services, Server APIs & Migrations
│   ├── types/                        # Shared JSDoc Interfaces
│   ├── ui/                           # Shared Brand UI Components
│   └── validation/                   # Student & Input Validation Schemas
│
├── api/index.js                      # Consolidated Vercel Serverless API
├── tests/security.test.mjs           # Automated Security & Contract Tests (node --test)
├── .github/workflows/ci.yml          # GitHub Actions CI Pipeline
│
├── supabase_schema.sql               # Single-File Copy-Paste Supabase Database Master Schema
├── turbo.json                        # Turborepo Build Pipeline Configuration
├── package.json                      # Monorepo Workspace Configuration
└── README.md
```

---

## 🗄️ Database Setup (Supabase)

The entire backend runs on Supabase PostgreSQL with Row-Level Security (RLS).

### Option A: Complete Database Setup (Recommended)
1. Open the [supabase_schema.sql](supabase_schema.sql) file in this repository.
2. Copy the entire contents.
3. In your Supabase Dashboard, go to **SQL Editor** -> **New Query**.
4. Paste the script and click **Run**.

This initializes all 18 subsystems:
- Academic System Settings & Dynamic Level Calculation
- Verified Institutional Student Registry
- Student Profiles & Auth
- OTP 2FA Verification System (Termii SMS & Resend Email)
- Verification Sessions & Rate Limiting
- Account Recovery Requests
- Administrative Users & Scopes (Portal vs Website CMS Isolation)
- Digital Student ID Card Applications & Verification
- Academic Courses & Curriculum
- Student Academic Results & CGPA Grading
- Departmental Dues & Clearance
- CMS Announcements, Events, Gallery & Media Assets
- Admin Security Audit Trail
- Row Level Security (RLS) Policies
- Pre-seeded Administrative Accounts, Student Registry, and Courses

### Option B: Incremental Migrations
For existing databases, incremental SQL migrations are available in [`packages/supabase/migrations/`](packages/supabase/migrations/). See the [Migrations README](packages/supabase/migrations/README.md) for details.

### 🔒 Administrative Access Setup
Administrative access is secured via scoped role-based access control (RBAC):
- **Super Admin (`super_admin`)**: Full cross-system access across portal operations and website publishing.
- **Portal Admin (`student_portal`)**: Scoped to student registry, verification audits, dues clearances, and ID cards.
- **Website Admin (`main_website`)**: Scoped to website announcements, news, events, gallery, and Cloudinary media library.

Administrative users are provisioned in the `admin_scopes` table with salted password hashes. Configure or rotate administrative accounts directly within your Supabase project dashboard.

---

## ⚡ Getting Started & Local Development

### 1. Install Monorepo Dependencies
```bash
npm install
```

### 2. Configure Environment Variables
Copy `.env.example` to `.env` in the root:
```bash
cp .env.example .env
```
Provide your Supabase URL, Anon Key, Cloudinary credentials, and communication API keys (Termii SMS and Resend Transactional Email). See [RESEND_EMAIL_SETUP.md](RESEND_EMAIL_SETUP.md) for full email setup and domain verification instructions.

### 3. Run Applications
```bash
# Start all applications concurrently (+ unified local API server on 127.0.0.1:3001)
npm run dev:api        # Unified local serverless API (http://127.0.0.1:3001)
npm run dev:all

# Or start specific applications:
npm run dev:website        # Main Website (http://localhost:5173)
npm run dev:portal         # Student Portal (http://localhost:5174)
npm run dev:website-admin  # Website CMS Admin (http://localhost:5175)
npm run dev:portal-admin   # Portal Operations Admin (http://localhost:5176)
npm run dev:upskill-hub    # Upskill Hub (http://localhost:5177)
npm run dev:electra        # Electra E-Voting Portal (http://localhost:5178)
npm run dev:electra-admin  # Electra Commission Admin (http://localhost:5179)
npm run dev:upskill-admin  # Upskill Hub Admin (http://localhost:5180)
```

### 4. Security Tests & Linting
```bash
npm test      # Run security, contract, architecture & payment/ID tests (50 tests via node --test)
npm run lint  # Lint all 8 frontend apps (0 errors, 0 warnings)
```

### 5. Security & RLS Rollout Order (Critical)
To keep all 4 admin dashboards working from their UI while locking down Supabase RLS:
1. Ensure `SESSION_SECRET`, `OTP_SALT`, `ELECTRA_OTP_SALT`, `SUPABASE_SERVICE_ROLE_KEY`, `BACHS_WEBHOOK_SECRET`, Backblaze B2 (`B2_*` — never `VITE_B2_*`), and Cloudinary (`CLOUDINARY_*`) server env vars (plus optional `GEMINI_API_KEY`) are configured in `.env` and Vercel. *(All 3 auth APIs enforce strict key separation and fail closed in production if `SESSION_SECRET` or `OTP_SALT` is missing.)*
2. Deploy the hardened `api/index.js` (includes scope-checked `POST /api/admin/db` with row-level `id_card_settings` namespace isolation, authenticated `/api/cloudinary/*`, `/api/resource-storage`, `/api/b2-download-token`, `/api/email/send`, `/api/ai/generate-curriculum`, large-file signed redirect on `/api/download` (>4 MB), strict `requireSuperAdmin` token verification, sanitized `text/plain` webhook challenge echoes, and fail-closed Bachs webhook validation).
3. All browser admin writes transparently route through `POST /api/admin/db` via `createSupabaseAdminWriteProxy` (`packages/supabase/src/adminDbClient.js`) while reads stay cached with explicit columns. Verify admin dashboard operations succeed via `/api/*`.
4. Run `packages/supabase/migrations/20261219_revoke_anon_admin_rpcs.sql`, `packages/supabase/migrations/20261219_lockdown_rls_policies.sql` (covers all 48+ public/private tables with an explicit `id IN (...)` allowlist for public `id_card_settings` reads), `packages/supabase/migrations/20261220_id_card_settings_versioning_and_rate_limits.sql`, `packages/supabase/migrations/20261220_privacy_data_requests.sql`, `packages/supabase/migrations/20261220_normalize_upskill_and_notifications.sql`, and `packages/supabase/migrations/20261220_backfill_normalized_from_id_card_settings.sql` in the Supabase SQL Editor. *(No tables or data rows are deleted.)*

> **Dependency & Quality Status:** All 8 frontend apps are harmonized on **React `^19.0.0`**, **`react-router-dom@^7.18.8`**, **Tailwind CSS `^4.0.15`**, and **Vite `^6.4.6`** (CI on **Node.js 24**) with **0 production `npm audit` vulnerabilities**, **0 ESLint errors**, **0 ESLint warnings**, **50/50 passing automated tests**, **0 wildcard `select('*')`**, **0 direct browser `admin_scopes` queries**, strict `script-src 'self'` CSP, unified `/api` dev proxy (`npm run dev:api`), lazy-loaded `jspdf` & `apps/electra` routes, normalized ADR-002 Wave 2 tables with read-through & dual-write, `ErrorBoundary` protection across all 8 apps, and `/upskill-hub/admin` redirecting to `/upskill-admin`.

---

## 📦 Production Builds

```bash
# Build all workspaces and bundle unified dist output
npm run build

# Build individual applications
npm run build:website
npm run build:portal
npm run build:website-admin
npm run build:portal-admin
npm run build:upskill-hub
npm run build:upskill-admin
npm run build:electra
npm run build:electra-admin
```

---

## 🚀 Deployment (Vercel)

The monorepo builds into a unified root `./dist` directory via `scripts/bundle-dist.js`, configured for single-project or multi-domain deployment on Vercel:

1. **Main Website**: `/` -> `dist/index.html`
2. **Student Portal**: `/portal` -> `dist/portal/index.html`
3. **Website Admin CMS**: `/admin` -> `dist/admin/index.html`
4. **Portal Admin Operations**: `/portal-admin` -> `dist/portal-admin/index.html`
5. **Upskill Hub**: `/upskill-hub` -> `dist/upskill-hub/index.html`
6. **Upskill Admin**: `/upskill-admin` -> `dist/upskill-admin/index.html`
7. **Electra Voter Portal**: `/electra` -> `dist/electra/index.html`
8. **Electra Commission Admin**: `/electra-admin` -> `dist/electra-admin/index.html`
9. **Unified Serverless API**: `/api/*` -> `api/index.js`

Canonical legacy/alias routes are redirected at the edge via `vercel.json` HTTP `308` redirects.

