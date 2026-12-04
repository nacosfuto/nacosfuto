import React from 'react';
import { motion } from 'framer-motion';
import { useLocation, useInRouterContext } from 'react-router-dom';
import { pageTransitionVariants } from '../motion-config.js';
import { PORTAL_PROFILES } from '../presets.js';

function RouterPageTransition({ portal, variant, className, routeKey, children }) {
  const location = useLocation();
  const profile = PORTAL_PROFILES[portal] || PORTAL_PROFILES.website;
  const presetKey = variant || profile.pageTransition || 'subtleFade';
  const preset = pageTransitionVariants[presetKey] || pageTransitionVariants.subtleFade;

  return (
    <motion.div
      key={routeKey || location.pathname}
      initial={preset.initial}
      animate={preset.animate}
      className={className}
    >
      {children}
    </motion.div>
  );
}

function StaticPageTransition({ portal, variant, className, routeKey, children }) {
  const profile = PORTAL_PROFILES[portal] || PORTAL_PROFILES.admin;
  const presetKey = variant || profile.pageTransition || 'instantFade';
  const preset = pageTransitionVariants[presetKey] || pageTransitionVariants.instantFade;

  return (
    <motion.div
      key={routeKey || 'static'}
      initial={preset.initial}
      animate={preset.animate}
      className={className}
    >
      {children}
    </motion.div>
  );
}

/**
 * Subtle, non-blocking route/tab entrance transition tailored per portal profile.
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
