import React, { useState, useEffect, useRef, useCallback } from 'react';
import { ChevronLeft, ChevronRight, Pause, Play } from 'lucide-react';
import { ensureGsapRegistered, prefersReducedMotion as getPrefersReducedMotion, MOTION_EASINGS } from '@nacos/animations';
import { getOptimizedImageUrl } from '@nacos/media';
import { 
  fetchPublishedHeroSlides, 
  getLocalPublishedHeroSlides, 
  CANONICAL_DEFAULT_HERO_SLIDES, 
  HERO_SLIDES_EVENT 
} from '@nacos/supabase';
import ScrollToTopLink from '../ScrollToTopLink';

const AUTOPLAY_INTERVAL_MS = 5500;

/**
 * Splits a headline into a primary upright line and a secondary emphasized phrase
 * so dynamic CMS titles keep a two-line editorial hero hierarchy.
 */
function splitHeroHeadline(text = '') {
  const trimmed = String(text).trim();
  if (!trimmed) return { primary: '', accent: '' };

  if (trimmed.includes('\n')) {
    const [first, ...rest] = trimmed.split('\n');
    return { primary: first.trim(), accent: rest.join(' ').trim() };
  }

  const sentenceBreak = trimmed.indexOf('. ');
  if (sentenceBreak > 0 && sentenceBreak < trimmed.length - 2) {
    return {
      primary: trimmed.slice(0, sentenceBreak + 1).trim(),
      accent: trimmed.slice(sentenceBreak + 2).trim()
    };
  }

  const commaIndex = trimmed.indexOf(', ');
  if (commaIndex > 0) {
    const afterComma = trimmed.slice(commaIndex + 2).trim();
    if (afterComma.split(/\s+/).length >= 2) {
      return {
        primary: trimmed.slice(0, commaIndex + 1).trim(),
        accent: afterComma
      };
    }
  }

  const words = trimmed.split(/\s+/);
  if (words.length < 4) {
    return { primary: trimmed, accent: '' };
  }

  const connectorWords = new Set(['&', 'and', 'of', 'for', 'in', 'to']);
  const splitCount =
    words.length >= 5 && connectorWords.has(words[words.length - 2].toLowerCase()) ? 3 : 2;

  return {
    primary: words.slice(0, words.length - splitCount).join(' '),
    accent: words.slice(words.length - splitCount).join(' ')
  };
}

export const HeroCarousel = ({
  cmsContent = {
    hero_headline: 'Empowering the Next Generation of Computer Scientists',
    hero_subtext: "Join FUTO's vibrant CS community. Innovate, learn, and lead the future of global computing technology."
  }
}) => {
  const [slides, setSlides] = useState(() => getLocalPublishedHeroSlides());
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isHovered, setIsHovered] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);
  const timerRef = useRef(null);
  const heroTextRef = useRef(null);

  // Guarantee instant non-empty carousel on initial load
  const activeSlides = (slides && slides.length > 0) ? slides : CANONICAL_DEFAULT_HERO_SLIDES;

  // Check reduced-motion preference
  useEffect(() => {
    if (typeof window !== 'undefined' && window.matchMedia) {
      const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
      setPrefersReducedMotion(mediaQuery.matches);
      const listener = (e) => setPrefersReducedMotion(e.matches);
      mediaQuery.addEventListener?.('change', listener);
      return () => mediaQuery.removeEventListener?.('change', listener);
    }
  }, []);

  // Preload all active slide images into browser cache for zero-lag transitions
  useEffect(() => {
    if (typeof window === 'undefined') return;
    activeSlides.forEach((slide) => {
      if (slide?.image_url) {
        const url = getOptimizedImageUrl(slide.image_url, {
          width: 1920,
          quality: 'auto',
          format: 'auto'
        });
        const img = new Image();
        img.src = url;
      }
    });
  }, [activeSlides]);

  // Load published slides from Supabase & synchronize
  const loadSlides = useCallback(async () => {
    try {
      const published = await fetchPublishedHeroSlides();
      if (Array.isArray(published) && published.length > 0) {
        setSlides(published);
        setCurrentIndex((prev) => prev % published.length);
      }
    } catch (err) {
      console.warn('Hero carousel slide fetch error:', err);
    }
  }, []);

  useEffect(() => {
    loadSlides();

    // Event listener for cross-tab or in-page admin sync
    const handleSync = () => loadSlides();
    window.addEventListener(HERO_SLIDES_EVENT, handleSync);

    return () => {
      window.removeEventListener(HERO_SLIDES_EVENT, handleSync);
    };
  }, [loadSlides]);

  const slideCount = activeSlides.length;

  const goToNext = useCallback(() => {
    if (slideCount <= 1) return;
    setCurrentIndex((prev) => (prev + 1) % slideCount);
  }, [slideCount]);

  const goToPrev = useCallback(() => {
    if (slideCount <= 1) return;
    setCurrentIndex((prev) => (prev - 1 + slideCount) % slideCount);
  }, [slideCount]);

  const goToSlide = useCallback((index) => {
    if (index >= 0 && index < slideCount) {
      setCurrentIndex(index);
    }
  }, [slideCount]);

  // Autoplay timer
  useEffect(() => {
    if (slideCount <= 1 || isPaused || isHovered || prefersReducedMotion) {
      if (timerRef.current) clearInterval(timerRef.current);
      return;
    }

    timerRef.current = setInterval(() => {
      goToNext();
    }, AUTOPLAY_INTERVAL_MS);

    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [slideCount, isPaused, isHovered, prefersReducedMotion, goToNext]);

  // Keyboard accessibility
  const handleKeyDown = (e) => {
    if (slideCount <= 1) return;
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      goToPrev();
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      goToNext();
    }
  };

  const currentSlide = activeSlides[currentIndex] || activeSlides[0];

  // Active text content: slide override or global CMS fallback
  const headline = (currentSlide && currentSlide.heading && currentSlide.heading.trim()) || cmsContent.hero_headline;
  const subtext = (currentSlide && currentSlide.subtext && currentSlide.subtext.trim()) || cmsContent.hero_subtext;
  const { primary: headlinePrimary, accent: headlineAccent } = splitHeroHeadline(headline);

  const ctaLink = currentSlide?.cta_link?.trim() || '';
  const ctaText = currentSlide?.cta_text?.trim() || '';
  const isExternalCta = /^https?:\/\//i.test(ctaLink);

  // Coordinated GSAP hero text entrance on mount and slide transition
  useEffect(() => {
    const container = heroTextRef.current;
    if (!container || prefersReducedMotion || getPrefersReducedMotion()) return undefined;
    const { gsap } = ensureGsapRegistered();
    const ctx = gsap.context(() => {
      const children = container.querySelectorAll('.hero-animate-item');
      if (children.length > 0) {
        gsap.fromTo(
          children,
          { opacity: 0, y: 18 },
          {
            opacity: 1,
            y: 0,
            duration: 0.65,
            stagger: 0.08,
            ease: MOTION_EASINGS.gsap,
            clearProps: 'transform,opacity'
          }
        );
      }
    }, heroTextRef);
    return () => ctx.revert();
  }, [currentIndex, prefersReducedMotion]);

  return (
    <section
      className="relative flex min-h-dvh h-dvh items-center justify-center overflow-hidden bg-gray-950 px-4 sm:px-6 focus:outline-hidden"
      role="region"
      aria-roledescription="carousel"
      aria-label="Department of Computer Science FUTO Hero Carousel"
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      onFocus={() => setIsHovered(true)}
      onBlur={() => setIsHovered(false)}
      onKeyDown={handleKeyDown}
      tabIndex={0}
    >
      {/* ─── Hero Slide Background Images ─── */}
      {activeSlides.map((slide, idx) => {
        const isActive = idx === currentIndex;
        const optimizedUrl = getOptimizedImageUrl(slide.image_url, {
          width: 1920,
          quality: 'auto',
          format: 'auto'
        });

        return (
          <img
            key={slide.id || idx}
            src={optimizedUrl}
            alt={slide.title || `FUTO Computer Science Hero Slide ${idx + 1}`}
            style={{
              objectPosition: slide.image_position || 'center 35%'
            }}
            className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-1000 ease-in-out pointer-events-none select-none ${
              isActive ? 'opacity-100 z-0' : 'opacity-0 -z-10'
            }`}
            fetchPriority={isActive || idx === 0 ? 'high' : 'auto'}
            loading={isActive || idx === 0 ? 'eager' : 'lazy'}
            decoding={isActive || idx === 0 ? 'sync' : 'async'}
          />
        );
      })}

      {/* ─── Top, Center & Bottom Readability Scrims ─── */}
      <div className="absolute inset-0 bg-gradient-to-b from-black/65 via-black/35 to-[#041801]/90 z-1 pointer-events-none" />
      <div className="absolute inset-0 bg-black/20 z-1 pointer-events-none" />

      {/* ─── Centered Hero Content (Headline, Subtext, Primary CTA) ─── */}
      <div
        ref={heroTextRef}
        className="relative z-10 pt-14 sm:pt-16 text-center px-2 sm:px-6 max-w-4xl mx-auto flex flex-col items-center"
      >
        <h1 className="hero-animate-item text-3xl sm:text-5xl md:text-6xl font-extrabold text-white mb-4 sm:mb-5 drop-shadow-lg tracking-tight leading-[1.15] text-balance">
          <span>{headlinePrimary}</span>
          {headlineAccent && (
            <>
              <br />
              <span className="text-[#4bd043] italic">{headlineAccent}</span>
            </>
          )}
        </h1>

        <p className="hero-animate-item text-sm sm:text-base md:text-lg text-gray-100/90 max-w-2xl drop-shadow font-normal leading-relaxed text-center">
          {subtext}
        </p>

        {/* Primary Slide Call to Action */}
        {ctaText && ctaLink && (
          <div className="hero-animate-item mt-7 sm:mt-8 flex items-center justify-center gap-3">
            {isExternalCta ? (
              <a
                href={ctaLink}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-primary-lg h-12 min-h-[48px] px-7 rounded-[var(--radius-button)] bg-[#138601] hover:bg-[#0f6c01] text-white font-medium tracking-[-0.005em] text-sm sm:text-base shadow-[var(--shadow-xs)] hover:shadow-[var(--shadow-md)] transition-all duration-300 active:scale-[0.99] cursor-pointer"
              >
                {ctaText}
              </a>
            ) : (
              <ScrollToTopLink
                to={ctaLink}
                className="btn-primary-lg h-12 min-h-[48px] px-7 rounded-[var(--radius-button)] bg-[#138601] hover:bg-[#0f6c01] text-white font-medium tracking-[-0.005em] text-sm sm:text-base shadow-[var(--shadow-xs)] hover:shadow-[var(--shadow-md)] transition-all duration-300 active:scale-[0.99] cursor-pointer"
              >
                {ctaText}
              </ScrollToTopLink>
            )}
          </div>
        )}
      </div>

      {/* ─── Bottom-Left Playback/Nav Controls & Bottom-Right Bar Indicators ─── */}
      {slideCount > 1 && (
        <div className="absolute bottom-6 sm:bottom-8 inset-x-0 z-20 pointer-events-none">
          <div className="site-container flex items-center justify-between gap-4">
            {/* Bottom-Left: Pause/Play, Prev, Next */}
            <div className="pointer-events-auto flex items-center gap-2 sm:gap-2.5">
              <button
                type="button"
                onClick={() => setIsPaused((prev) => !prev)}
                aria-label={isPaused ? 'Resume hero slideshow' : 'Pause hero slideshow'}
                aria-pressed={isPaused}
                className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-black/35 hover:bg-black/60 text-white border border-white/20 backdrop-blur-md flex items-center justify-center transition-all duration-200 cursor-pointer shadow-lg active:scale-95 focus:outline-hidden focus:ring-2 focus:ring-[#4bd043]"
              >
                {isPaused ? (
                  <Play className="w-4 h-4 fill-current ml-0.5" />
                ) : (
                  <Pause className="w-4 h-4" />
                )}
              </button>

              <button
                type="button"
                onClick={goToPrev}
                aria-label="Previous hero slide"
                className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-black/35 hover:bg-black/60 text-white border border-white/20 backdrop-blur-md flex items-center justify-center transition-all duration-200 cursor-pointer shadow-lg active:scale-95 focus:outline-hidden focus:ring-2 focus:ring-[#4bd043]"
              >
                <ChevronLeft className="w-4 h-4 sm:w-5 sm:h-5" strokeWidth={2.25} />
              </button>

              <button
                type="button"
                onClick={goToNext}
                aria-label="Next hero slide"
                className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-black/35 hover:bg-black/60 text-white border border-white/20 backdrop-blur-md flex items-center justify-center transition-all duration-200 cursor-pointer shadow-lg active:scale-95 focus:outline-hidden focus:ring-2 focus:ring-[#4bd043]"
              >
                <ChevronRight className="w-4 h-4 sm:w-5 sm:h-5" strokeWidth={2.25} />
              </button>
            </div>

            {/* Bottom-Right: Minimalist Horizontal Line Indicators */}
            <div
              className="pointer-events-auto flex items-center gap-2 py-2"
              role="tablist"
              aria-label="Hero slide indicators"
            >
              {activeSlides.map((slide, idx) => {
                const isActive = idx === currentIndex;
                return (
                  <button
                    key={slide.id || idx}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    aria-label={`Go to slide ${idx + 1} of ${slideCount}`}
                    onClick={() => goToSlide(idx)}
                    className={`h-[3px] transition-all duration-300 rounded-full cursor-pointer focus:outline-hidden focus:ring-1 focus:ring-white ${
                      isActive
                        ? 'w-10 sm:w-12 bg-[#4bd043] shadow-xs'
                        : 'w-6 sm:w-8 bg-white/35 hover:bg-white/75'
                    }`}
                  />
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Screen reader live region for slide announcement */}
      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {slideCount > 0
          ? `Slide ${currentIndex + 1} of ${slideCount}: ${headline}`
          : headline}
      </div>
    </section>
  );
};

export default HeroCarousel;
