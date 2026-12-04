import React, { useRef, useEffect } from 'react';
import gsap from 'gsap';
import { createScrollReveal, createStaggerReveal } from '../gsap.js';
import { MOTION_DURATIONS, MOTION_STAGGERS } from '../presets.js';

/**
 * GSAP ScrollTrigger-coordinated section reveal wrapper.
 * Automatically cleans up via gsap.context and immediately restores full
 * visibility under prefers-reduced-motion.
 */
export function Reveal({
  children,
  className = '',
  y = 24,
  x = 0,
  delay = 0,
  duration = MOTION_DURATIONS.slow,
  start = 'top 88%',
  staggerSelector = null,
  stagger = MOTION_STAGGERS.base,
  as: Tag = 'div',
  ...props
}) {
  const ref = useRef(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;

    const ctx = gsap.context(() => {
      if (staggerSelector) {
        const items = el.querySelectorAll(staggerSelector);
        if (items.length > 0) {
          createStaggerReveal(items, el, { y, duration, stagger, start });
          return;
        }
      }
      createScrollReveal(el, { y, x, delay, duration, start });
    }, ref);

    return () => ctx.revert();
  }, [y, x, delay, duration, start, staggerSelector, stagger]);

  return (
    <Tag ref={ref} className={className} {...props}>
      {children}
    </Tag>
  );
}
