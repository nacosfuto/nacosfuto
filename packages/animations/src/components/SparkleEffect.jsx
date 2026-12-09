import React, { useMemo } from 'react';
import { motion } from 'framer-motion';
import { useReducedMotion } from '../useReducedMotion.js';

const SPARKLE_COLORS = [
  '#4bd043',
  '#138601',
  '#fbbf24',
  '#86efac',
  '#fde68a',
];

function createSparkles(count) {
  // Deterministic distribution across the section so SSR/hydration and re-renders stay consistent
  return Array.from({ length: count }, (_, i) => {
    const angle = (i * 137.508) % 360;
    const rad = (angle * Math.PI) / 180;
    const left = 6 + ((i * 29 + 11) % 88);
    const top = 8 + ((i * 37 + 17) % 82);
    const size = 10 + ((i * 7) % 14);
    const delay = (i % 8) * 0.12;
    const duration = 1.8 + ((i * 3) % 10) * 0.14;
    const driftX = Math.cos(rad) * (12 + (i % 4) * 6);
    const driftY = Math.sin(rad) * (12 + (i % 4) * 6) - 10;
    const color = SPARKLE_COLORS[i % SPARKLE_COLORS.length];

    return {
      id: i,
      left: `${left}%`,
      top: `${top}%`,
      size,
      delay,
      duration,
      driftX,
      driftY,
      color,
    };
  });
}

/**
 * Scroll-triggered decorative sparkle particle overlay.
 * Respects prefers-reduced-motion and renders pointer-events-none GPU-only transforms.
 */
export function SparkleEffect({ active = false, count = 24, className = '' }) {
  const reducedMotion = useReducedMotion();
  const sparkles = useMemo(() => createSparkles(count), [count]);

  if (reducedMotion || !active) {
    return null;
  }

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 overflow-hidden z-20 ${className}`}
    >
      {sparkles.map((s) => (
        <motion.svg
          key={s.id}
          viewBox="0 0 24 24"
          fill="none"
          style={{
            position: 'absolute',
            left: s.left,
            top: s.top,
            width: s.size,
            height: s.size,
            willChange: 'transform, opacity',
          }}
          initial={{ opacity: 0, scale: 0, rotate: -30, x: 0, y: 0 }}
          animate={{
            opacity: [0, 1, 0.85, 0],
            scale: [0, 1.25, 0.9, 0],
            rotate: [0, 75, 160],
            x: [0, s.driftX * 0.6, s.driftX],
            y: [0, s.driftY * 0.6, s.driftY],
          }}
          transition={{
            duration: s.duration,
            delay: s.delay,
            repeat: Infinity,
            repeatDelay: 1.4 + (s.id % 5) * 0.35,
            ease: 'easeOut',
          }}
        >
          <path
            d="M12 0L14.59 9.41L24 12L14.59 14.59L12 24L9.41 14.59L0 12L9.41 9.41L12 0Z"
            fill={s.color}
          />
        </motion.svg>
      ))}
    </div>
  );
}
