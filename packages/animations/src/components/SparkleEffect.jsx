import React, { useEffect, useRef } from 'react';
import { useReducedMotion } from '../useReducedMotion.js';

const CONFETTI_COLORS = [
  '#4bd043', // NACOS bright green
  '#138601', // NACOS primary green
  '#fbbf24', // Gold
  '#fde047', // Bright yellow
  '#34d399', // Emerald
  '#38bdf8', // Sky blue
  '#f472b6', // Pink
  '#ffffff', // White shimmer
];

const SHAPES = ['ribbon', 'flower', 'bubble', 'ribbon', 'flower'];

function spawnCannonVolley(particles, width, height, countPerSide) {
  const originY = height * 0.72;

  for (let side = 0; side < 2; side++) {
    const isLeft = side === 0;
    const originX = isLeft ? -8 : width + 8;

    for (let i = 0; i < countPerSide; i++) {
      // Aim upward and inward from each side of the screen
      const spreadAngle = isLeft
        ? (-Math.PI / 2) + 0.35 + Math.random() * 0.65   // ~ -70deg to -33deg (up-right)
        : (-Math.PI / 2) - 0.35 - Math.random() * 0.65;  // ~ -110deg to -147deg (up-left)

      const speed = 11 + Math.random() * 13;
      const shape = SHAPES[Math.floor(Math.random() * SHAPES.length)];

      particles.push({
        x: originX,
        y: originY + (Math.random() - 0.5) * 60,
        vx: Math.cos(spreadAngle) * speed * (width < 640 ? 0.65 : 1),
        vy: Math.sin(spreadAngle) * speed,
        size: shape === 'bubble' ? 3.5 + Math.random() * 4.5 : 6 + Math.random() * 6,
        color: CONFETTI_COLORS[Math.floor(Math.random() * CONFETTI_COLORS.length)],
        shape,
        rotation: Math.random() * Math.PI * 2,
        rotationSpeed: (Math.random() - 0.5) * 0.22,
        tiltAngle: Math.random() * Math.PI * 2,
        tiltSpeed: 0.08 + Math.random() * 0.12,
        swayPhase: Math.random() * Math.PI * 2,
        swaySpeed: 0.04 + Math.random() * 0.05,
        alpha: 1,
        life: 0,
        maxLife: 150 + Math.random() * 90,
      });
    }
  }
}

function drawFlower(ctx, radius) {
  const petals = 5;
  ctx.beginPath();
  for (let i = 0; i < petals * 2; i++) {
    const r = i % 2 === 0 ? radius : radius * 0.42;
    const angle = (i * Math.PI) / petals;
    const px = Math.cos(angle) * r;
    const py = Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
}

/**
 * Side-cannon party-popper confetti burst triggered on scroll.
 * Shoots shiny ribbons, bubbles, and flower sparkles from both sides of the screen.
 * Respects prefers-reduced-motion.
 */
export function SparkleEffect({ active = false, className = '' }) {
  const reducedMotion = useReducedMotion();
  const canvasRef = useRef(null);
  const hasFiredRef = useRef(false);

  useEffect(() => {
    if (reducedMotion || !active || hasFiredRef.current) {
      return undefined;
    }

    const canvas = canvasRef.current;
    if (!canvas) return undefined;

    hasFiredRef.current = true;
    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    let width = window.innerWidth;
    let height = window.innerHeight;

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    window.addEventListener('resize', resize);

    const particles = [];
    const perSide = width < 640 ? 32 : 52;
    spawnCannonVolley(particles, width, height, perSide);

    const secondVolleyTimer = setTimeout(() => {
      spawnCannonVolley(particles, width, height, Math.floor(perSide * 0.7));
    }, 220);

    let rafId = null;

    const render = () => {
      ctx.clearRect(0, 0, width, height);

      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.life += 1;

        // Physics: air drag, gravity, gentle horizontal flutter
        p.vx *= 0.985;
        p.vy = p.vy * 0.985 + 0.24;
        p.swayPhase += p.swaySpeed;
        p.x += p.vx + Math.sin(p.swayPhase) * 0.6;
        p.y += p.vy;
        p.rotation += p.rotationSpeed;
        p.tiltAngle += p.tiltSpeed;

        const progress = p.life / p.maxLife;
        p.alpha = progress > 0.72 ? Math.max(0, 1 - (progress - 0.72) / 0.28) : 1;

        if (p.life >= p.maxLife || p.y > height + 40) {
          particles.splice(i, 1);
          continue;
        }

        ctx.save();
        ctx.globalAlpha = p.alpha;
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rotation);
        ctx.fillStyle = p.color;

        if (p.shape === 'bubble') {
          ctx.beginPath();
          ctx.arc(0, 0, p.size, 0, Math.PI * 2);
          ctx.fill();
        } else if (p.shape === 'flower') {
          const flutter = 0.55 + Math.abs(Math.cos(p.tiltAngle)) * 0.45;
          ctx.scale(1, flutter);
          drawFlower(ctx, p.size * 0.75);
        } else {
          // Shiny tumbling confetti ribbon
          const flutter = Math.cos(p.tiltAngle);
          ctx.scale(1, Math.max(0.2, Math.abs(flutter)));
          ctx.fillRect(-p.size * 0.6, -p.size * 0.3, p.size * 1.2, p.size * 0.6);
        }

        ctx.restore();
      }

      if (particles.length > 0) {
        rafId = requestAnimationFrame(render);
      } else {
        ctx.clearRect(0, 0, width, height);
      }
    };

    rafId = requestAnimationFrame(render);

    return () => {
      clearTimeout(secondVolleyTimer);
      window.removeEventListener('resize', resize);
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [active, reducedMotion]);

  if (reducedMotion) {
    return null;
  }

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={`pointer-events-none fixed inset-0 z-50 ${className}`}
    />
  );
}
