# Agent Rules & Guidelines

## Yellow Pages Business Cover Images
- Whenever adding or displaying business images/flyers in **Yellow Pages** (`YellowPages.jsx`), always set the `imagePosition` property to align the crop so that the brand name and main title logo on the flyer are clearly visible inside the card's header area.
- Common positions:
  - `top left`: for top-left aligned brand logos (e.g., Peacemaker Tech)
  - `top right`: for top-right aligned brand logos (e.g., Niforix)
  - `top center`: for top-centered brand titles/logos (e.g., Cypher.dev)

## Dynamic Live Data & Cloudinary/Supabase Synchronization
- **Zero Hardcoded Mock Data**: For all dynamic public sections and management dashboards—including **Alumni**, **Events**, **Campus Clubs**, **Yellow Pages**, **News / Articles**, **Gallery**, **NACOS Executives**, and **Spiritual Life**—never hardcode mock/demo items or Unsplash image links into components or service files.
- **Strict Supabase & Cloudinary Sourced**: All entities must be loaded live from Supabase database tables (`media_assets`, `website_events`, `website_news`, `website_gallery`, `id_card_settings`, etc.) and rendered via Cloudinary CDN URLs (`@nacos/media`).
- **Clean Empty Fallbacks**: Initial fallback arrays must default to `[]`. When no database records exist, dashboards and public pages must cleanly show empty states or real live additions created through the admin dashboards.
- **Admin Dashboard Synchronization**: All create, edit, approve, and delete actions performed in `website-admin` and `portal-admin` must immediately persist to Supabase and propagate in real-time across client views.

## Explicit Column Selection (No Universal Table Wildcards `*`)
- **Zero Wildcard `select('*')`**: Never use wildcard `select('*')` or query universal tables when calling a database table. Always explicitly specify the exact columns required for that entity or view (e.g., `select('id, student_id, registration_number, payment_type, amount, status, metadata')`).
- **Prevent Schema Breakage**: Explicit column selection prevents PostgreSQL `42703` column-not-found errors, avoids caching obsolete table definitions, ensures schema resilience when columns evolve, and guards against over-fetching or leaking sensitive data.
- **Specific Row & Column Targeting**: When retrieving single records or specific values, always target the explicit columns and use `.maybeSingle()` or `.single()` with targeted `.eq()` / `.or()` clauses rather than scanning universal tables.

## Global Animation, Smooth Scrolling & Interaction Rules (`@nacos/animations`)
- **Centralized Architecture Only**: All smooth scrolling, scroll-triggered reveals, page transitions, and modal/drawer animations MUST use `@nacos/animations` (`packages/animations/src`) as documented in `docs/ANIMATIONS.md` and `docs/PORTAL_ARCHITECTURE.md`. Never create ad-hoc `new Lenis()` instances or scatter conflicting global GSAP configurations in individual components.
- **Clear Library Boundaries**: Use **Lenis** strictly via `NacosAnimationProvider`, **GSAP + ScrollTrigger** for coordinated public-site hero/scroll reveals, and **Framer Motion** for component-level UI transitions (modals, drawers, dropdowns, tabs, accordions). Never animate the same element with both GSAP and Framer Motion.
- **Preserve Native Scrolling Where Required**: Never enable Lenis smooth scrolling on administrative dashboards (`website-admin`, `portal-admin`, `upskill-admin`, `electra-admin`), the Electoral voting portal (`electra`), the Student Portal (`portal`), the Upskill Course Player (`/courses/:id/learn`), modals (`[role="dialog"]`, `[data-lenis-prevent]`), or nested scrollable tables/containers.
- **Never Block Critical Flows & Respect Reduced Motion**: Do not alter election voting/verification logic, course enrolment/progress/playback, auth guards, or payment flows with animations, and always respect `prefers-reduced-motion`.

## Centralized State Management & Minimal-Egress Caching (`@nacos/state`)
- **Use `@nacos/state` Across All Apps**: Every app (`website`, `website-admin`, `portal`, `portal-admin`, `electra`, `electra-admin`, `upskill-hub`, `upskill-admin`) must wrap its root in `NacosQueryProvider` and use **TanStack Query** (`useQuery`, `nacosQueryClient`, `QUERY_KEYS`) for server data and **Zustand** (`useStudentSessionStore`, `useAcademicStore`, `useElectionUIStore`) for client/session state.
- **Minimal Bandwidth & Egress First**: Never refetch entire tables on every route transition or window focus (`refetchOnWindowFocus: false` is enforced globally). Always configure appropriate `staleTime` windows, reuse `QUERY_KEYS` across pages, and persist slow-changing public/catalog data (`courses`, `events`, `news`, `gallery`, `notices`, `academic-settings`, `homepage-cms`) via the centralized cache.
- **Incremental / In-Place Realtime Updates**: When Supabase Realtime (`broadcast` or `postgres_changes`) signals a change (such as `result_updated` on Electra), patch the cached data in-place (`patchElectionResultsInCache` / `queryClient.setQueryData`) or invalidate only the specific affected `queryKey`—never trigger full-page or full-database reloads when only a subset of fields changed.



