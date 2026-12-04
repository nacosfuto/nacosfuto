import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { MOTION_DURATIONS, MOTION_EASINGS, MOTION_STAGGERS } from './presets.js';
import { prefersReducedMotion } from './useReducedMotion.js';

let isRegistered = false;

export function ensureGsapRegistered() {
  if (!isRegistered && typeof window !== 'undefined') {
    gsap.registerPlugin(ScrollTrigger);
    gsap.defaults({
      ease: MOTION_EASINGS.gsap,
      duration: MOTION_DURATIONS.slow
    });
    isRegistered = true;
  }
  return { gsap, ScrollTrigger };
}

export function refreshScrollTrigger() {
  if (typeof window === 'undefined') return;
  ensureGsapRegistered();
  requestAnimationFrame(() => {
    ScrollTrigger.refresh();
  });
}

/**
 * Coordinates ScrollTrigger reveal on a single element or section.
 * Never permanently hides content when reduced-motion is enabled.
 */
export function createScrollReveal(target, options = {}) {
  if (!target || typeof window === 'undefined') return null;
  if (prefersReducedMotion()) {
    gsap.set(target, { opacity: 1, y: 0, x: 0, scale: 1, clearProps: 'transform,opacity' });
    return null;
  }

  ensureGsapRegistered();

  const {
    y = 24,
    x = 0,
    duration = MOTION_DURATIONS.slow,
    delay = 0,
    ease = MOTION_EASINGS.gsap,
    start = 'top 86%',
    trigger = target
  } = options;

  return gsap.fromTo(
    target,
    { opacity: 0, y, x },
    {
      opacity: 1,
      y: 0,
      x: 0,
      duration,
      delay,
      ease,
      clearProps: 'transform,opacity',
      scrollTrigger: {
        trigger,
        start,
        once: true
      }
    }
  );
}

/**
 * Staggered entrance for card grids and structured lists.
 */
export function createStaggerReveal(targets, triggerElement, options = {}) {
  if (!targets || !targets.length || typeof window === 'undefined') return null;
  if (prefersReducedMotion()) {
    gsap.set(targets, { opacity: 1, y: 0, scale: 1, clearProps: 'transform,opacity' });
    return null;
  }

  ensureGsapRegistered();

  const {
    y = 20,
    duration = MOTION_DURATIONS.base + 0.14,
    stagger = MOTION_STAGGERS.base,
    ease = MOTION_EASINGS.gsap,
    start = 'top 85%'
  } = options;

  return gsap.fromTo(
    targets,
    { opacity: 0, y },
    {
      opacity: 1,
      y: 0,
      duration,
      stagger,
      ease,
      clearProps: 'transform,opacity',
      scrollTrigger: {
        trigger: triggerElement || targets[0],
        start,
        once: true
      }
    }
  );
}

export { gsap, ScrollTrigger };
