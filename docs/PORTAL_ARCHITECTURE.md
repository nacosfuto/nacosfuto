# NACOS FUTO Ecosystem Portal & Application Architecture

This document catalogs every application, portal, authentication boundary, routing setup, and scroll/interaction profile in the `nacosfuto-1` monorepo.

## 1. Deployment Topology

All 8 frontend applications are built independently via Vite and assembled into `./dist` by `scripts/bundle-dist.js` (no duplicate root `dist/assets/` copying), then routed under `https://nacosfuto.com.ng/` via `vercel.json` HTTP `308` edge redirects and rewrites alongside the unified serverless API at `/api/*` (`api/index.js`).

### Security & Minimal-Egress Write Path
- **Admin Dashboard Writes:** `packages/supabase/src/adminDbClient.js` (`createSupabaseAdminWriteProxy`) transparently routes authenticated browser admin writes through **`POST /api/admin/db`** using `SUPABASE_SERVICE_ROLE_KEY` on the server, enforcing per-table RBAC (`TABLE_SCOPES`), row-level `id_card_settings` namespace isolation, mandatory filters on update/delete, protected-field guards in `or()` filters, and shared `isSafeColumnList()` validation (`packages/supabase/src/server/apiSecurityHelpers.js`) across `select`, `insert`, `upsert`, and chained `select()` ops.
- **Zero Direct Browser `admin_scopes` Access:** `packages/auth/src/portalAuth.js` and `packages/supabase/src/adminAuth.js` route all admin login, verification, listing, and permission updates exclusively through `/api/admin/*` with `credentials: 'include'`; transient network errors preserve valid sessions (`degraded: true`).
- **Student Self-Service Result Guard:** `POST /api/student/db` forces `is_official = false` / `is_published = false` on student `insert`/`upsert` and enforces `.eq('is_official', false).eq('is_published', false)` on student `update`/`delete` for `student_results` and `results`.
- **NDPA 2023 Persistence & Strict CSP:** `POST /api/privacy/data-request` persists requests to `public.privacy_data_requests`, validates `dispatchEmail()` status, and returns HTTP `502` if neither succeeds. `vercel.json` enforces strict `script-src 'self'` CSP with inline scripts externalized to `apps/electra/public/theme-init.js` and `apps/portal/public/gateway-redirect.js`.
- **Unified Dev API Proxy:** All 8 `vite.config.js` files proxy `/api` to `http://127.0.0.1:3001` (`npm run dev:api` running `scripts/dev-api.js` against `api/index.js`) with zero duplicated inline dev middleware.
- **AI Rate Limiting & Lazy PDF/Route Splitting:** `POST /api/ai/generate-curriculum` enforces distributed rate limiting (20 req/hour per admin). `jspdf`/`jspdf-autotable` are dynamically imported in `generateAcademicRecordPdf.js` and `electionResultsPdf.js`, and `apps/electra` lazily splits all 8 secondary routes.
- **Auth Key Separation & OTP Hardening:** `studentAuthApi.js`, `adminAuthApi.js`, and `electraAuthApi.js` strictly require `SESSION_SECRET` in production (never falling back to `SUPABASE_SERVICE_ROLE_KEY`), and student/admin OTP verification uses constant-time comparison against salted SHA-256 hashes only (`OTP_SALT` / `SESSION_SECRET` required in production).
- **Large File Downloads:** `GET /api/download` redirects files larger than 4 MB to short-lived signed Backblaze B2 URLs (`b2ContentDisposition: attachment`) to stay within Vercel's 4.5 MB serverless response cap.
- **Reads & Egress:** Public CMS/catalog reads remain cached client-side via `@nacos/state` (TanStack Query) with explicit column selection.
- **Electra Production Integrity:** In-memory and `id_card_settings` JSON-blob fallbacks in `electraAuthApi.js` are disabled in production (`NODE_ENV === 'production'` or Vercel); normalized PostgreSQL tables are required. `apps/electra-admin` is wrapped in an `ErrorBoundary`, and `apps/upskill-hub` redirects `/admin*` to `/upskill-admin`.

---

## 2. Discovered Applications & Portals

### A. Public Website (`apps/website` -> `/`)
- **Purpose:** Official public website for NACOS FUTO & Department of Computer Science, FUTO.
- **Public Routes:** `/`, `/about`, `/about/nacos-executives`, `/about/administration`, `/about/anthems`, `/about/calendar`, `/about/gallery`, `/about/alumni`, `/academics`, `/programs`, `/admissions`, `/how-to-apply`, `/admission-requirements`, `/tuition-fees`, `/news`, `/news/:id`, `/events`, `/resources`, `/resources/preview/:id`, `/research`, `/campus-clubs`, `/spiritual-life`, `/yellow-pages`, `/students`, `/campus-tour`, `/health-services`, `/contact`, `/faqs`, `/report-emergency`, `/hackathons/the-agentic-build`, `/hackathons/the-agentic-build/apply`.
- **Restricted / Gateway Routes:** `/verify/id/:id`, `/admin-hub`, `/admin-portal`, `/admin-gateway` (`noindex`).
- **Scroll & Motion:** Lenis smooth scroll (auto-disabled on `/admin-hub*`) + GSAP ScrollTrigger (`HeroCarousel`, `DepartmentStats`, `Cards`, `HomeNewsSection`, `PastEvents`, `Analytics`, `QuickHelpCTA`, `TechTeamSection`, `Home` Alumni) + Framer Motion (`PageTransition`, `MobileNav`, `ResourcesOverlay`, `NewsArticleModal`).

### B. Electoral Platform (`apps/electra` -> `/electra`)
- **Purpose:** Official NACOS FUTO Independent Student Electoral Commission (ISEC) e-voting and election transparency platform (**NACOS FUTO Electoral / Electra**).
- **Routes:** `/electra`, `/electra/accreditation`, `/electra/contestants`, `/electra/manifestos`, `/electra/results`, `/electra/guidelines`, `/electra/where-to-vote`, `/electra/news-and-press`, `/electra/vote` (session-gated ballot).
- **Authentication Boundary:** Voter accreditation & single-use OTP verified server-side via `/api/electra/*`; voting session token stored client-side.
- **Scroll & Motion:** **Native scrolling preserved** (`portal="electra"`, `smoothScroll: false`). Framer Motion `PageTransition`, `ElectraHome` card stagger, `ElectraNavbar` mobile drawer, `ManifestoModal`, and `BallotVotingModal` (zero delay on vote submission).

### C. Upskill Platform (`apps/upskill-hub` -> `/upskill-hub`)
- **Purpose:** Open learning and technical skills development platform (**NACOS FUTO Upskill**).
- **Public Routes:** `/upskill-hub`, `/upskill-hub/courses`, `/upskill-hub/courses/:id`, `/upskill-hub/courses/:id/preview`, `/upskill-hub/workshops`, `/upskill-hub/resources`, `/upskill-hub/instructors/:id`, `/upskill-hub/login`, `/upskill-hub/sign-up`.
- **Authenticated / Private Routes:** `/upskill-hub/courses/:id/learn` (`CoursePlayer`), `/upskill-hub/my-learning`, `/upskill-hub/my-workshops`, `/upskill-hub/profile`, `/upskill-hub/create-course`, `/upskill-hub/admin`.
- **Scroll & Motion:** Lenis enabled ONLY on public/catalog pages; **automatically disabled** on `/courses/:id/learn` (`CoursePlayer`) and `/admin` routes so video playback, lesson completion, and progress tracking remain distraction-free. Framer Motion handles `Layout` non-player transitions and `Navbar` dropdown/mobile drawer.

### D. Student Portal (`apps/portal` -> `/portal`)
- **Purpose:** Official student academic, dues payment, digital ID card, and clearance hub (**NACOS FUTO Student Portal**).
- **Public Entry Routes:** `/portal` (`/login`), `/portal/register`.
- **Authenticated / Private Routes (`PortalLayout` 1-hour inactivity guard):** `/portal/dashboard`, `/portal/courses`, `/portal/results`, `/portal/dues`, `/portal/id-card`, `/portal/receipt`, `/portal/payment/*`, `/portal/events`, `/portal/notices`, `/portal/profile`, `/portal/verify/id/:id`, `/portal/admin-hub`.
- **Scroll & Motion:** **Native scrolling preserved** (`portal="portal"`, `smoothScroll: false`) for data tables, receipts, ID previews, and forms. Framer Motion powers `PageTransition`, `NoticeModal`, and `PortalLayout` settings modal & sidebar backdrop.

### E. Administrative & Management Dashboards (`portal="admin"`)
1. **Website Admin CMS (`apps/website-admin` -> `/admin`)** — Content management for news, events, gallery, alumni, yellow pages, clubs, executives, hero slides, and admin users (`AdminProtectedRoute`).
2. **Portal Admin (`apps/portal-admin` -> `/portal-admin`)** — Student registry, dues clearance, ID card approvals, courses, results, notices, and resources (`PortalAdminProtectedRoute`).
3. **Upskill Admin (`apps/upskill-admin` -> `/upskill-admin`)** — Course catalog, lesson curriculum, live workshops, instructor review, and learner enrolments (`UpskillAdminLayout`).
4. **Electra Commission Admin (`apps/electra-admin` -> `/electra-admin`)** — Elections, executive offices, certified contestants, voter roll, news releases, and cryptographic tallies (`ElectraAdminLogin`).
- **Scroll & Motion:** **Native scrolling strictly preserved** across all 4 admin dashboards (`smoothScroll: false`). Uses fast `instantFade` Framer Motion transitions and `dropdownVariants` / backdrop fades without obstructing tables, forms, or modals.

---

## 3. Shared Monorepo Packages

- `@nacos/animations`: Centralized Lenis, GSAP ScrollTrigger, Framer Motion presets, and React components.
- `@nacos/config`: Academic rules, grading, ID card templates, dynamic URLs (`urls.js`), and centralized SEO metadata (`seo.js`).
- `@nacos/auth`: Admin session verification, permissions, and RBAC scopes.
- `@nacos/supabase`: Supabase client, service modules, and server APIs.
- `@nacos/media`: Cloudinary media manifest, folder registry, and `CloudinaryImage` / `MediaUpload`.
- `@nacos/ui`, `@nacos/database`, `@nacos/types`, `@nacos/validation`: Shared UI primitives, DB client, types, and student validation.
