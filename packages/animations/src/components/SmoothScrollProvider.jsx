import React, { createContext, useContext, useEffect, useRef } from 'react';
import { useLocation, useInRouterContext } from 'react-router-dom';
import { MotionConfig } from 'framer-motion';
import { initLenis, destroyLenis, scrollToTarget, getLenisInstance } from '../lenis.js';
import { refreshScrollTrigger } from '../gsap.js';
import { PORTAL_PROFILES } from '../presets.js';
import { useReducedMotion } from '../useReducedMotion.js';
import { FloatingScrollbar } from './FloatingScrollbar.jsx';

const ScrollContext = createContext({
  scrollTo: scrollToTarget,
  getLenis: getLenisInstance,
  isSmoothActive: false
});

export function useNacosScroll() {
  return useContext(ScrollContext);
}

function RouterAwareScrollManager({ children, portal, enableSmoothScroll }) {
  const location = useLocation();
  const reducedMotion = useReducedMotion();
  const profile = PORTAL_PROFILES[portal] || PORTAL_PROFILES.website;
  const prevPathRef = useRef(location.pathname);

  const isRouteExcluded = (profile.excludedSmoothRoutes || []).some((pattern) =>
    pattern.test(location.pathname)
  );

  const shouldEnableLenis =
    (enableSmoothScroll !== undefined ? enableSmoothScroll : profile.smoothScroll) &&
    !isRouteExcluded &&
    !reducedMotion;

  useEffect(() => {
    if (shouldEnableLenis) {
      initLenis();
      const rafId = requestAnimationFrame(() => refreshScrollTrigger());
      return () => cancelAnimationFrame(rafId);
    }

    destroyLenis();
    return undefined;
  }, [shouldEnableLenis]);

  useEffect(() => () => destroyLenis(), []);

  useEffect(() => {
    const pathChanged = prevPathRef.current !== location.pathname;
    prevPathRef.current = location.pathname;

    if (location.hash && !location.hash.includes('auth_user=')) {
      const target = document.querySelector(location.hash);
      if (target) {
        requestAnimationFrame(() => scrollToTarget(target, { offset: -72 }));
        return undefined;
      }
    }

    if (pathChanged) {
      scrollToTarget(0, { immediate: true });
      if (profile.gsapReveals) {
        const timer = setTimeout(() => refreshScrollTrigger(), 120);
        return () => clearTimeout(timer);
      }
    }
    return undefined;
  }, [location.pathname, location.hash, profile.gsapReveals]);

  return (
    <ScrollContext.Provider
      value={{
        scrollTo: scrollToTarget,
        getLenis: getLenisInstance,
        isSmoothActive: shouldEnableLenis
      }}
    >
      {children}
    </ScrollContext.Provider>
  );
}

function StandaloneScrollManager({ children, portal, enableSmoothScroll }) {
  const reducedMotion = useReducedMotion();
  const profile = PORTAL_PROFILES[portal] || PORTAL_PROFILES.admin;
  const shouldEnableLenis =
    (enableSmoothScroll !== undefined ? enableSmoothScroll : profile.smoothScroll) &&
    !reducedMotion;

  useEffect(() => {
    if (shouldEnableLenis) {
      initLenis();
      return () => destroyLenis();
    }
    destroyLenis();
    return undefined;
  }, [shouldEnableLenis]);

  return (
    <ScrollContext.Provider
      value={{
        scrollTo: scrollToTarget,
        getLenis: getLenisInstance,
        isSmoothActive: shouldEnableLenis
      }}
    >
      {children}
    </ScrollContext.Provider>
  );
}

export function NacosAnimationProvider({ children, portal = 'website', enableSmoothScroll }) {
  const inRouter = useInRouterContext();

  return (
    <MotionConfig reducedMotion="user">
      <FloatingScrollbar />
      {inRouter ? (
        <RouterAwareScrollManager portal={portal} enableSmoothScroll={enableSmoothScroll}>
          {children}
        </RouterAwareScrollManager>
      ) : (
        <StandaloneScrollManager portal={portal} enableSmoothScroll={enableSmoothScroll}>
          {children}
        </StandaloneScrollManager>
      )}
    </MotionConfig>
  );
}
