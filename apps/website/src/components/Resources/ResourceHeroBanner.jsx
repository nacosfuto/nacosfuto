import React from 'react';

const ResourceHeroBanner = ({
  heroSlides,
  activeSlideIndex,
  setActiveSlideIndex,
  setActiveCategory,
  scrollToCatalog,
}) => (
  <div className="relative w-full h-[140px] sm:h-[180px] md:h-[210px] overflow-hidden flex items-center justify-center select-none">
    <div
      className="absolute inset-0 bg-cover bg-center transition-all duration-700 transform scale-105"
      style={{ backgroundImage: `url(${heroSlides[activeSlideIndex].bgImage})` }}
    />
    <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/65 to-black/75" />

    <div className="relative z-10 max-w-4xl mx-auto px-4 sm:px-6 text-center flex flex-col items-center">
      <h1 className="text-lg sm:text-2xl md:text-3xl font-black text-white uppercase tracking-wide sm:tracking-wider drop-shadow-[0_2px_8px_rgba(0,0,0,0.9)] transition-all duration-500 leading-tight">
        {heroSlides[activeSlideIndex].title}
      </h1>

      <p className="mt-1.5 sm:mt-2 text-xs sm:text-sm text-gray-200/95 max-w-2xl font-normal leading-relaxed drop-shadow-md line-clamp-2 sm:line-clamp-none">
        {heroSlides[activeSlideIndex].subtitle}{' '}
        <button
          type="button"
          onClick={() => {
            setActiveCategory(heroSlides[activeSlideIndex].category);
            scrollToCatalog();
          }}
          className="text-[#4bd043] hover:text-[#38bdf8] font-bold underline transition-colors cursor-pointer ml-1 inline-flex items-center gap-0.5"
        >
          <span>{heroSlides[activeSlideIndex].linkText}</span>
        </button>
      </p>
    </div>

    <div className="absolute bottom-2.5 sm:bottom-3 right-4 sm:right-8 flex items-center gap-2 z-10">
      {heroSlides.map((slide, idx) => (
        <button
          key={slide.id}
          type="button"
          onClick={() => setActiveSlideIndex(idx)}
          aria-label={`Switch to slide ${idx + 1}`}
          className={`rounded-full transition-all duration-300 cursor-pointer ${
            activeSlideIndex === idx
              ? 'w-2.5 h-2.5 bg-white scale-125 shadow-lg'
              : 'w-1.5 h-1.5 sm:w-2 sm:h-2 bg-white/40 hover:bg-white/75'
          }`}
        />
      ))}
    </div>
  </div>
);

export default ResourceHeroBanner;
