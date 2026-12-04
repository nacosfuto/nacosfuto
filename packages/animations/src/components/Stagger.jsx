import React from 'react';
import { motion } from 'framer-motion';
import { staggerContainerVariants, staggerItemVariants } from '../motion-config.js';
import { MOTION_STAGGERS } from '../presets.js';

export function Stagger({
  children,
  className = '',
  stagger = MOTION_STAGGERS.base,
  delayChildren = 0,
  immediate = false,
  once = true,
  amount = 0.08,
  ...props
}) {
  const variants = staggerContainerVariants(stagger, delayChildren);

  if (immediate) {
    return (
      <motion.div
        variants={variants}
        initial="hidden"
        animate="visible"
        className={className}
        {...props}
      >
        {children}
      </motion.div>
    );
  }

  return (
    <motion.div
      variants={variants}
      initial="hidden"
      whileInView="visible"
      viewport={{ once, amount }}
      className={className}
      {...props}
    >
      {children}
    </motion.div>
  );
}

export function StaggerItem({ children, className = '', ...props }) {
  return (
    <motion.div variants={staggerItemVariants} className={className} {...props}>
      {children}
    </motion.div>
  );
}
