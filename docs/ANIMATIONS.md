# NACOS FUTO Ecosystem Animation Architecture (`@nacos/animations`)

This document defines the centralized animation, smooth-scrolling, and UI motion system shared across the NACOS FUTO monorepo.

## 1. Libraries & Clear Responsibilities

| Library | Responsibility | Where Used |
| --- | --- | --- |
| **Lenis** (`lenis`) | Smooth vertical wheel/touch scrolling, anchor scrolling, nested-scroll prevention | Main Public Website (`apps/website`), Upskill public/catalog views (`apps/upskill-hub`) |
| **GSAP + ScrollTrigger** (`gsap`, `@gsap/react`) | Coordinated hero entrances, scroll-triggered section & staggered card reveals | Main Public Website (`apps/website`) |
| **Framer Motion** (`framer-motion`) | Component-level UI interactions: page transitions, modals, drawers, dropdowns, accordions, card staggers | All 8 applications (via `NacosAnimationProvider` + `MotionConfig reducedMotion="user"`) |

> **Golden Rule:** Never let GSAP and Framer Motion animate the same DOM element simultaneously. Keep GSAP scoped to ScrollTrigger/hero containers (`Reveal`, `HeroCarousel`) and Framer Motion scoped to route transitions and interactive overlays (`PageTransition`, `ModalTransition`, `AnimatePresence` drawers/dropdowns).

---

## 2. Shared Package Structure (`packages/animations/src/`)

- `presets.js`: Motion design tokens (`MOTION_DURATIONS`, `MOTION_EASINGS`, `MOTION_STAGGERS`, `LENIS_DEFAULT_OPTIONS`) and `PORTAL_PROFILES` (`website`, `upskill`, `electra`, `portal`, `admin`).
- `lenis.js`: Singleton Lenis manager (`initLenis`, `destroyLenis`, `scrollToTarget`, `shouldPreventLenis`).
  - Enforces **at most one active Lenis instance** globally.
  - Synchronizes `lenis.on('scroll', ScrollTrigger.update)` with `gsap.ticker`.
  - Automatically prevents smooth-scroll hijacking inside `[data-lenis-prevent]`, `[role="dialog"]`, `[aria-modal="true"]`, `textarea`, `select`, `pre`, `code`, `iframe`, and any nested `overflow-y: auto|scroll` container (`shouldPreventLenis`).
  - Handles `#anchor` links smoothly with header offset.
- `gsap.js`: Single `ScrollTrigger` registration (`ensureGsapRegistered`), `refreshScrollTrigger()`, `createScrollReveal()`, and `createStaggerReveal()`. All reveals use `once: true` and `clearProps: 'transform,opacity'`.
- `motion-config.js`: Shared Framer Motion variants (`pageTransitionVariants`, `modalBackdropVariants`, `modalDialogVariants`, `drawerVariants`, `dropdownVariants`, `accordionVariants`, `staggerContainerVariants`, `staggerItemVariants`).
- `useReducedMotion.js`: SSR-safe `prefersReducedMotion()` and React hook `useReducedMotion()`.
- `components/`:
  - `NacosAnimationProvider` (`SmoothScrollProvider.jsx`): Portal-aware Lenis + `<MotionConfig reducedMotion="user">` provider. Safely supports both Router-wrapped apps and standalone apps (e.g. `electra-admin`).
  - `PageTransition.jsx`: Subtle non-blocking route/tab entrance transition tailored per portal profile.
  - `Reveal.jsx`: GSAP ScrollTrigger wrapper with `gsap.context` cleanup.
  - `FadeIn.jsx`, `Stagger.jsx`, `StaggerItem`, `TextReveal.jsx`, `ModalTransition.jsx`.

---

## 3. Portal-Specific Profiles (`PORTAL_PROFILES`)

| Profile | Smooth Scroll (Lenis) | GSAP ScrollTrigger | Page Transition | Rationale |
| --- | --- | --- | --- | --- |
| `website` | Enabled (excluding `/admin-hub*`) | Enabled | `fadeSlide` (280ms) | Rich editorial public experience |
| `upskill` | Enabled on public/catalog routes; **disabled** on `/courses/:id/learn` & `/admin` | Disabled | `fadeSlide` via `Layout.jsx` (non-player only) | Engaging catalog without distracting video/lesson learners |
| `electra` | **Disabled** (native scroll) | Disabled | `subtleFade` (200ms) | Maximum clarity, responsiveness, and zero interference with voting/results |
| `portal` | **Disabled** (native scroll) | Disabled | `subtleFade` (200ms) | Snappy tables, receipts, ID cards, and clearance forms |
| `admin` | **Disabled** (native scroll) | Disabled | `instantFade` (160ms) | Productivity-first CMS, registries, and data grids |

---

## 4. CSS Compatibility (`index.css`)

In apps where Lenis is active (`website`, `upskill-hub`), `html.lenis` and `.lenis.lenis-smooth` enforce `scroll-behavior: auto !important;` so native CSS `scroll-behavior: smooth` never double-interpolates against Lenis.

---

## 5. Reduced-Motion & Performance Guarantees

1. **OS Reduced Motion:** `NacosAnimationProvider` wraps every app in `<MotionConfig reducedMotion="user">`, `initLenis()` aborts and destroys any Lenis instance when `prefersReducedMotion()` is true, and GSAP utilities immediately apply final visible styles (`opacity: 1`, `y: 0`).
2. **GPU-Composited Properties Only:** Reveals animate `transform` and `opacity` only (no layout-thrashing `width`/`top`/`margin` animations).
3. **Lifecycle Cleanup:** All GSAP animations run inside `gsap.context(() => ..., ref)` and call `ctx.revert()` on unmount; Lenis unregisters its `gsap.ticker` callback and click listeners on `destroyLenis()`.

---

## 6. How to Add Animations Safely

1. Wrap new public pages in `Reveal` or `FadeIn` / `Stagger` from `@nacos/animations` — never instantiate `new Lenis()` directly in a component.
2. Mark custom nested scrollable panels or modals with `data-lenis-prevent="true"` so wheel events stay native inside them.
3. Never delay or block critical actions (voting buttons, payment checkouts, form submits, course lesson completion) behind animation callbacks.
