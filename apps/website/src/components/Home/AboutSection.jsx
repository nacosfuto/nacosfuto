import React from 'react';
import { FaArrowRight } from 'react-icons/fa';
import ScrollToTopLink from '../ScrollToTopLink';
import { Reveal } from '@nacos/animations';

const DEPT_FRONT_IMAGE =
  'https://res.cloudinary.com/a2mmcttn/image/upload/v1791331578/nacos/gallery/gallery_dept_front.jpg';

const AboutSection = () => {
  return (
    <section
      id="about-us"
      className="py-16 lg:py-24 bg-[#f8f9fa] dark:bg-[#061e02] border-b border-gray-200/80 dark:border-[#138601]/20 text-black dark:text-white transition-colors duration-300"
    >
      <div className="site-container">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-center">
          {/* Departmental Frontage Image */}
          <Reveal
            y={24}
            className="lg:col-span-6 group rounded-[var(--radius-section)] overflow-hidden shadow-[var(--shadow-sm)] border border-gray-200 dark:border-[#138601]/30 ring-1 ring-inset ring-black/5 dark:ring-white/10 aspect-[4/3] bg-gray-200 dark:bg-[#083002]"
          >
            <img
              src={DEPT_FRONT_IMAGE}
              alt="Department of Computer Science, Federal University of Technology, Owerri"
              className="w-full h-full object-cover object-center group-hover:scale-[1.02] transition-transform duration-700"
              loading="lazy"
            />
          </Reveal>

          {/* Institutional Narrative */}
          <Reveal y={20} className="lg:col-span-6 space-y-6">
            <div>
              <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-black dark:text-white mb-4">
                About{' '}
                <span className="text-[#138601] dark:text-[#4bd043]">Us</span>
              </h2>
              <div className="space-y-4 text-sm sm:text-base text-gray-700 dark:text-gray-300 leading-relaxed">
                <p>
                  The{' '}
                  <strong className="text-black dark:text-white font-semibold">
                    Department of Computer Science
                  </strong>{' '}
                  at the Federal University of Technology, Owerri (FUTO) is a
                  centre of computing education and research dedicated to
                  training software engineers, systems architects, and
                  researchers driving Nigeria&apos;s digital economy.
                </p>
                <p>
                  Alongside the department, the{' '}
                  <strong className="text-black dark:text-white font-semibold">
                    Nigeria Association of Computing Students (NACOS) — FUTO
                    Chapter
                  </strong>{' '}
                  serves as the official student body uniting undergraduates
                  through academic mentorship, technical workshops, innovation
                  programmes, and student leadership.
                </p>
              </div>
            </div>

            {/* Institutional Pillars */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
              <div className="p-4 rounded-[var(--radius-card)] bg-white dark:bg-[#083002] border border-gray-200 dark:border-[#138601]/30 border-l-4 border-l-[#138601]">
                <h3 className="text-sm font-bold text-black dark:text-white mb-1">
                  Department of Computer Science
                </h3>
                <p className="text-xs text-gray-600 dark:text-gray-300 leading-relaxed">
                  NUC-accredited undergraduate and postgraduate programmes in
                  computing and research.
                </p>
              </div>

              <div className="p-4 rounded-[var(--radius-card)] bg-white dark:bg-[#083002] border border-gray-200 dark:border-[#138601]/30 border-l-4 border-l-[#138601]">
                <h3 className="text-sm font-bold text-black dark:text-white mb-1">
                  NACOS FUTO Chapter
                </h3>
                <p className="text-xs text-gray-600 dark:text-gray-300 leading-relaxed">
                  Empowering computing students through peer mentorship,
                  community events, and tech leadership.
                </p>
              </div>
            </div>

            {/* Actions */}
            <div className="flex flex-wrap items-center gap-3 pt-2">
              <ScrollToTopLink
                to="/about"
                className="btn-primary inline-flex items-center gap-2 px-6 py-2.5 bg-[#138601] hover:bg-[#0f6c01] text-white font-medium tracking-[-0.005em] text-sm rounded-[var(--radius-button)] shadow-[var(--shadow-xs)] hover:shadow-[var(--shadow-sm)] transition-all duration-300 active:scale-[0.99] min-h-[44px]"
              >
                <span>Explore Department</span>
                <FaArrowRight className="text-xs" />
              </ScrollToTopLink>

              <ScrollToTopLink
                to="/about/nacos-executives"
                className="inline-flex items-center gap-2 px-6 py-2.5 bg-white dark:bg-[#083002] text-black dark:text-white hover:text-[#138601] dark:hover:text-[#4bd043] border border-gray-200 dark:border-[#138601]/40 font-medium tracking-[-0.005em] text-sm rounded-[var(--radius-button)] shadow-[var(--shadow-xs)] transition-all duration-300 active:scale-[0.99] min-h-[44px]"
              >
                <span>NACOS Leadership</span>
              </ScrollToTopLink>
            </div>
          </Reveal>
        </div>
      </div>
    </section>
  );
};

export default AboutSection;
