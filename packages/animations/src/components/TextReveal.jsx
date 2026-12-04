import React from 'react';
import { motion } from 'framer-motion';
import { MOTION_DURATIONS, MOTION_EASINGS } from '../presets.js';

/**
 * Editorial text entrance reveal using GPU-only transform + opacity.
 */
export function TextReveal({
  children,
  className = '',
  delay = 0,
  duration = MOTION_DURATIONS.base + 0.1,
  immediate = true,
  as = 'div',
  ...props
}) {
  const Component = motion[as] || motion.div;

  if (immediate) {
    return (
      <Component
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration, delay, ease: MOTION_EASINGS.framer }}
        className={className}
        {...props}
      >
        {children}
      </Component>
    );
  }

  return (
    <Component
      initial={{ opacity: 0, y: 14 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.2 }}
      transition={{ duration, delay, ease: MOTION_EASINGS.framer }}
      className={className}
      {...props}
    >
      {children}
    </Component>
  );
}
