import React, { useEffect, useRef, useState, useCallback } from 'react';
import { getLenisInstance } from '../lenis.js';

/**
 * Floating macOS-style overlay scrollbar that leaves the page 100% full-width
 * (no static scrollbar gutter), expands smoothly when hovered or approached,
 * and supports pointer dragging + track-click jumping.
 */
export function FloatingScrollbar() {
  const [metrics, setMetrics] = useState({
    scrollable: false,
    thumbHeight: 40,
    thumbTop: 0,
    trackHeight: 0
  });
  const [isHovered, setIsHovered] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [isScrolling, setIsScrolling] = useState(false);
  const [isFinePointer, setIsFinePointer] = useState(false);

  const trackRef = useRef(null);
  const scrollTimerRef = useRef(null);
  const dragStateRef = useRef({ startY: 0, startScrollTop: 0 });

  // Enable floating scrollbar only on fine-pointer (desktop/mouse/trackpad) devices
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(pointer: fine)');
    setIsFinePointer(mq.matches);
    const onChange = (e) => setIsFinePointer(e.matches);
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);

  const updateMetrics = useCallback(() => {
    if (typeof window === 'undefined') return;
    const doc = document.documentElement;
    const scrollHeight = doc.scrollHeight;
    const clientHeight = window.innerHeight || doc.clientHeight;
    const maxScroll = scrollHeight - clientHeight;

    if (maxScroll <= 4) {
      setMetrics((prev) => (prev.scrollable ? { ...prev, scrollable: false } : prev));
      return;
    }

    const trackHeight = trackRef.current ? trackRef.current.clientHeight : Math.max(100, clientHeight - 12);
    const ratio = clientHeight / scrollHeight;
    const thumbHeight = Math.max(36, Math.min(trackHeight * 0.65, trackHeight * ratio));
    const scrollTop = window.scrollY || doc.scrollTop || 0;
    const progress = Math.min(1, Math.max(0, scrollTop / maxScroll));
    const thumbTop = progress * (trackHeight - thumbHeight);

    setMetrics({
      scrollable: true,
      thumbHeight,
      thumbTop,
      trackHeight
    });
  }, []);

  useEffect(() => {
    if (!isFinePointer) return;

    updateMetrics();

    const handleScroll = () => {
      updateMetrics();
      setIsScrolling(true);
      if (scrollTimerRef.current) clearTimeout(scrollTimerRef.current);
      scrollTimerRef.current = setTimeout(() => {
        setIsScrolling(false);
      }, 1100);
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    window.addEventListener('resize', updateMetrics, { passive: true });

    let ro = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(() => updateMetrics());
      ro.observe(document.documentElement);
      if (document.body) ro.observe(document.body);
    }

    return () => {
      window.removeEventListener('scroll', handleScroll);
      window.removeEventListener('resize', updateMetrics);
      if (ro) ro.disconnect();
      if (scrollTimerRef.current) clearTimeout(scrollTimerRef.current);
    };
  }, [isFinePointer, updateMetrics]);

  // Dragging logic
  useEffect(() => {
    if (!isDragging) return;

    const handlePointerMove = (e) => {
      const doc = document.documentElement;
      const maxScroll = doc.scrollHeight - (window.innerHeight || doc.clientHeight);
      const usableTrack = Math.max(1, metrics.trackHeight - metrics.thumbHeight);
      const deltaY = e.clientY - dragStateRef.current.startY;
      const scrollDelta = (deltaY / usableTrack) * maxScroll;
      const targetScroll = Math.min(maxScroll, Math.max(0, dragStateRef.current.startScrollTop + scrollDelta));

      const lenis = getLenisInstance();
      if (lenis) {
        lenis.scrollTo(targetScroll, { immediate: true });
      }
      window.scrollTo(0, targetScroll);
    };

    const handlePointerUp = () => {
      setIsDragging(false);
      document.body.style.userSelect = '';
    };

    document.body.style.userSelect = 'none';
    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerUp);

    return () => {
      document.body.style.userSelect = '';
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerUp);
    };
  }, [isDragging, metrics.trackHeight, metrics.thumbHeight]);

  if (!isFinePointer) return null;

  const handleThumbPointerDown = (e) => {
    e.stopPropagation();
    e.preventDefault();
    dragStateRef.current = {
      startY: e.clientY,
      startScrollTop: window.scrollY || document.documentElement.scrollTop || 0
    };
    setIsDragging(true);
  };

  const handleTrackPointerDown = (e) => {
    if (!trackRef.current) return;
    const rect = trackRef.current.getBoundingClientRect();
    const clickY = e.clientY - rect.top - metrics.thumbHeight / 2;
    const usableTrack = Math.max(1, metrics.trackHeight - metrics.thumbHeight);
    const ratio = Math.min(1, Math.max(0, clickY / usableTrack));
    const doc = document.documentElement;
    const maxScroll = doc.scrollHeight - (window.innerHeight || doc.clientHeight);
    const targetScroll = ratio * maxScroll;

    const lenis = getLenisInstance();
    if (lenis) {
      lenis.scrollTo(targetScroll, { duration: 0.45 });
    } else {
      window.scrollTo({ top: targetScroll, behavior: 'smooth' });
    }
  };

  const isExpanded = isHovered || isDragging;
  const opacity = isExpanded ? 1 : isScrolling ? 0.8 : 0.28;

  return (
    <>
      {/* Hide native root scrollbar gutter on fine-pointer desktops so layout fills 100% width */}
      <style>{`
        @media (pointer: fine) {
          html, body {
            scrollbar-width: none !important;
            -ms-overflow-style: none !important;
          }
          html::-webkit-scrollbar,
          body::-webkit-scrollbar {
            display: none !important;
            width: 0 !important;
            height: 0 !important;
          }
        }
        @media print {
          .nacos-floating-scrollbar {
            display: none !important;
          }
        }
      `}</style>

      {metrics.scrollable && (
        <div
          ref={trackRef}
          aria-hidden="true"
          className="nacos-floating-scrollbar"
          onMouseEnter={() => setIsHovered(true)}
          onMouseLeave={() => setIsHovered(false)}
          onPointerDown={handleTrackPointerDown}
          style={{
            position: 'fixed',
            top: '6px',
            bottom: '6px',
            right: '2px',
            width: '22px',
            zIndex: 9999,
            display: 'flex',
            justifyContent: 'flex-end',
            paddingRight: '3px',
            cursor: 'pointer'
          }}
        >
          <div
            onPointerDown={handleThumbPointerDown}
            style={{
              position: 'relative',
              transform: `translate3d(0, ${metrics.thumbTop}px, 0)`,
              height: `${metrics.thumbHeight}px`,
              width: isExpanded ? '10px' : '5px',
              borderRadius: '9999px',
              backgroundColor: isExpanded
                ? 'var(--color-primary, #138601)'
                : 'rgba(15, 23, 42, 0.36)',
              boxShadow: isExpanded ? '0 2px 8px rgba(0, 0, 0, 0.22)' : 'none',
              opacity,
              cursor: isDragging ? 'grabbing' : 'grab',
              transition:
                'width 180ms cubic-bezier(0.22, 1, 0.36, 1), opacity 220ms ease, background-color 180ms ease, box-shadow 180ms ease'
            }}
          />
        </div>
      )}
    </>
  );
}

export default FloatingScrollbar;
