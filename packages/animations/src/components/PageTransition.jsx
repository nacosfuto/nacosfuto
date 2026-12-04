import React, { useEffect, useRef } from 'react';
import { useLocation, useInRouterContext } from 'react-router-dom';
import { getLenisInstance } from '../lenis.js';
import { refreshScrollTrigger } from '../gsap.js';
import { PORTAL_PROFILES } from '../presets.js';
import { useReducedMotion } from '../useReducedMotion.js';

const TRANSITION_PROFILES = {
  fadeSlide: { duration: 240, y: 6, fromOpacity: 0.2 },
  subtleFade: { duration: 180, y: 3, fromOpacity: 0.35 },
  instantFade: { duration: 140, y: 0, fromOpacity: 0.5 }
};

function usePostCommitTransition(ref, activeKey, portal, variant) {
  const reducedMotion = useReducedMotion();
  const animRef = useRef(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;

    const profile = PORTAL_PROFILES[portal] || PORTAL_PROFILES.website;
    const presetKey = variant || profile.pageTransition || 'subtleFade';
    const config = TRANSITION_PROFILES[presetKey] || TRANSITION_PROFILES.subtleFade;

    // Ensure Lenis height and GSAP ScrollTrigger positions match the newly resolved route
    const rafId = requestAnimationFrame(() => {
      const lenis = getLenisInstance();
      if (lenis && typeof lenis.resize === 'function') {
        lenis.resize();
      }
      if (profile.gsapReveals) {
        refreshScrollTrigger();
      }
    });

    if (animRef.current) {
      animRef.current.cancel();
      animRef.current = null;
    }

    // Animate via Web Animations API post-commit with fill: 'none' so React Suspense
    // boundaries can never trap the route wrapper at opacity: 0.
    if (!reducedMotion && typeof el.animate === 'function') {
      try {
        const fromTransform = config.y ? `translate3d(0, ${config.y}px, 0)` : 'none';
        const toTransform = config.y ? 'translate3d(0, 0, 0)' : 'none';
        animRef.current = el.animate(
          [
            { opacity: config.fromOpacity, transform: fromTransform },
            { opacity: 1, transform: toTransform }
          ],
          {
            duration: config.duration,
            easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
            fill: 'none'
          }
        );
      } catch {
        animRef.current = null;
      }
    }

    return () => {
      cancelAnimationFrame(rafId);
      if (animRef.current) {
        animRef.current.cancel();
        animRef.current = null;
      }
    };
  }, [ref, activeKey, portal, variant, reducedMotion]);
}

function RouterPageTransition({ portal, variant, className, routeKey, children }) {
  const location = useLocation();
  const containerRef = useRef(null);
  const activeKey = routeKey || `${location.pathname}${location.search}`;

  usePostCommitTransition(containerRef, activeKey, portal, variant);

  return (
    <div ref={containerRef} className={className}>
      {children}
    </div>
  );
}

function StaticPageTransition({ portal, variant, className, routeKey, children }) {
  const containerRef = useRef(null);

  usePostCommitTransition(containerRef, routeKey || 'static', portal, variant);

  return (
    <div ref={containerRef} className={className}>
      {children}
    </div>
  );
}

/**
 * Subtle, non-blocking route/tab entrance transition tailored per portal profile.
 * Never holds children at opacity: 0 during React Suspense boundaries.
 */
export function PageTransition({
  children,
  portal = 'website',
  variant,
  className = '',
  routeKey
}) {
  const inRouter = useInRouterContext();

  if (inRouter) {
    return (
      <RouterPageTransition portal={portal} variant={variant} className={className} routeKey={routeKey}>
        {children}
      </RouterPageTransition>
    );
  }

  return (
    <StaticPageTransition portal={portal} variant={variant} className={className} routeKey={routeKey}>
      {children}
    </StaticPageTransition>
  );
}
