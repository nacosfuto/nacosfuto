/**
 * Shared Motion Design System Tokens for the NACOS FUTO Ecosystem
 * Restrained, high-craft timing and easing curves across all portals.
 */

export const MOTION_DURATIONS = {
  instant: 0.14,
  fast: 0.22,
  base: 0.36,
  slow: 0.56,
  hero: 0.72
};

export const MOTION_EASINGS = {
  framer: [0.22, 1, 0.36, 1],
  framerExit: [0.4, 0, 1, 1],
  css: 'cubic-bezier(0.22, 1, 0.36, 1)',
  gsap: 'power3.out',
  gsapSoft: 'power2.out',
  lenis: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t))
};

export const MOTION_STAGGERS = {
  tight: 0.04,
  base: 0.06,
  relaxed: 0.09
};

export const LENIS_DEFAULT_OPTIONS = {
  duration: 1.05,
  easing: MOTION_EASINGS.lenis,
  smoothWheel: true,
  wheelMultiplier: 0.95,
  touchMultiplier: 1.4,
  infinite: false
};

/**
 * Portal-specific motion profiles.
 * Preserves native scroll in data-heavy dashboards, voting terminals, and course players.
 */
export const PORTAL_PROFILES = {
  website: {
    key: 'website',
    smoothScroll: true,
    gsapReveals: true,
    pageTransition: 'fadeSlide',
    durationScale: 1,
    excludedSmoothRoutes: [/^\/admin-hub/, /^\/admin-portal/, /^\/admin-gateway/]
  },
  upskill: {
    key: 'upskill',
    smoothScroll: true,
    gsapReveals: false,
    pageTransition: 'fadeSlide',
    durationScale: 0.85,
    excludedSmoothRoutes: [
      /^\/upskill-hub\/courses\/[^/]+\/learn/,
      /^\/courses\/[^/]+\/learn/,
      /^\/upskill-hub\/admin/,
      /^\/admin/
    ]
  },
  electra: {
    key: 'electra',
    smoothScroll: false,
    gsapReveals: false,
    pageTransition: 'subtleFade',
    durationScale: 0.75,
    excludedSmoothRoutes: [/.*/]
  },
  portal: {
    key: 'portal',
    smoothScroll: false,
    gsapReveals: false,
    pageTransition: 'subtleFade',
    durationScale: 0.8,
    excludedSmoothRoutes: [/.*/]
  },
  admin: {
    key: 'admin',
    smoothScroll: false,
    gsapReveals: false,
    pageTransition: 'instantFade',
    durationScale: 0.7,
    excludedSmoothRoutes: [/.*/]
  }
};
