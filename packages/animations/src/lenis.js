import Lenis from 'lenis';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { LENIS_DEFAULT_OPTIONS } from './presets.js';
import { prefersReducedMotion } from './useReducedMotion.js';

let activeLenis = null;
let tickerCallback = null;
let anchorClickHandler = null;
let scrollTriggerBound = false;

/**
 * Determines whether a DOM node is inside a nested scroll container, modal,
 * table wrapper, or interactive editor that requires native scrolling.
 */
export function shouldPreventLenis(node) {
  if (!node || typeof node.closest !== 'function') return false;
  if (
    node.closest(
      '[data-lenis-prevent], [role="dialog"], [aria-modal="true"], textarea, select, pre, code, iframe, .monaco-editor'
    )
  ) {
    return true;
  }

  let current = node;
  while (current && current !== document.body && current !== document.documentElement) {
    const style = window.getComputedStyle(current);
    const overflowY = style.overflowY;
    const isScrollable =
      (overflowY === 'auto' || overflowY === 'scroll') &&
      current.scrollHeight > current.clientHeight + 2;
    if (isScrollable) {
      return true;
    }
    current = current.parentElement;
  }

  return false;
}

export function getLenisInstance() {
  return activeLenis;
}

export function destroyLenis() {
  if (anchorClickHandler && typeof document !== 'undefined') {
    document.removeEventListener('click', anchorClickHandler);
    anchorClickHandler = null;
  }

  if (tickerCallback) {
    gsap.ticker.remove(tickerCallback);
    tickerCallback = null;
  }

  if (activeLenis) {
    activeLenis.destroy();
    activeLenis = null;
  }

  scrollTriggerBound = false;

  if (typeof document !== 'undefined') {
    document.documentElement.classList.remove('lenis', 'lenis-smooth');
  }
}

/**
 * Initializes a single centralized Lenis instance synchronized with GSAP ScrollTrigger.
 * Safe against duplicate initializations and respects prefers-reduced-motion.
 */
export function initLenis(options = {}) {
  if (typeof window === 'undefined' || prefersReducedMotion()) {
    destroyLenis();
    return null;
  }

  if (activeLenis) {
    return activeLenis;
  }

  gsap.registerPlugin(ScrollTrigger);

  const lenis = new Lenis({
    ...LENIS_DEFAULT_OPTIONS,
    ...options,
    prevent: shouldPreventLenis
  });

  activeLenis = lenis;
  document.documentElement.classList.add('lenis', 'lenis-smooth');

  if (!scrollTriggerBound) {
    lenis.on('scroll', ScrollTrigger.update);
    scrollTriggerBound = true;
  }

  tickerCallback = (time) => {
    lenis.raf(time * 1000);
  };
  gsap.ticker.add(tickerCallback);
  gsap.ticker.lagSmoothing(0);

  // Smooth anchor link navigation (#section)
  anchorClickHandler = (event) => {
    const anchor = event.target?.closest?.('a[href^="#"]');
    if (!anchor) return;
    const href = anchor.getAttribute('href');
    if (!href || href === '#') return;
    const target = document.querySelector(href);
    if (!target) return;
    event.preventDefault();
    lenis.scrollTo(target, { offset: -72, duration: 1.0 });
  };
  document.addEventListener('click', anchorClickHandler);

  return lenis;
}

export function scrollToTarget(target = 0, opts = {}) {
  if (typeof window === 'undefined') return;

  if (activeLenis && !prefersReducedMotion()) {
    activeLenis.scrollTo(target, {
      immediate: opts.immediate ?? false,
      offset: opts.offset ?? 0,
      duration: opts.duration ?? 0.9
    });
    if (opts.immediate && target === 0) {
      if (typeof activeLenis.resize === 'function') {
        activeLenis.resize();
      }
      window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    }
    return;
  }

  if (typeof target === 'number') {
    window.scrollTo({ top: target, left: 0, behavior: opts.immediate ? 'instant' : 'smooth' });
  } else if (typeof target === 'string') {
    const el = document.querySelector(target);
    if (el) {
      el.scrollIntoView({ behavior: opts.immediate ? 'auto' : 'smooth' });
    }
  } else if (target && typeof target.scrollIntoView === 'function') {
    target.scrollIntoView({ behavior: opts.immediate ? 'auto' : 'smooth' });
  }
}
