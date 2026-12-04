import React from 'react';
import { motion } from 'framer-motion';
import { MOTION_DURATIONS, MOTION_EASINGS } from '../presets.js';

export function FadeIn({
  children,
  className = '',
  delay = 0,
  duration = MOTION_DURATIONS.base,
  y = 14,
  once = true,
  amount = 0.12,
  as = 'div',
  immediate = false,
  ...props
}) {
  const Component = motion[as] || motion.div;

  if (immediate) {
    return (
      <Component
        initial={{ opacity: 0, y }}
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
      initial={{ opacity: 0, y }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once, amount }}
      transition={{ duration, delay, ease: MOTION_EASINGS.framer }}
      className={className}
      {...props}
    >
      {children}
    </Component>
  );
}
