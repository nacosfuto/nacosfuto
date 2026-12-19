import React from 'react';
import { Briefcase, ExternalLink } from 'lucide-react';
import Navbar from '../components/Nav/Navbar';
import Footer from '../components/Footer';

const Careers = () => {
  return (
    <div className="min-h-screen flex flex-col bg-white dark:bg-[#041801] text-gray-900 dark:text-white transition-colors duration-300">
      <Navbar />

      <main className="flex-grow flex items-center justify-center py-16 sm:py-24 px-4">
        <div className="max-w-xl w-full text-center p-8 sm:p-12 rounded-2xl bg-gray-50/80 dark:bg-[#083002] border border-gray-200 dark:border-[#138601]/30 shadow-sm space-y-5">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-[#138601]/10 dark:bg-[#138601]/25 border border-[#138601]/20 flex items-center justify-center text-[#138601] dark:text-[#4bd043]">
            <Briefcase className="w-7 h-7" />
          </div>

          <div className="space-y-2">
            <h1 className="text-2xl sm:text-3xl font-extrabold text-gray-900 dark:text-white tracking-tight">
              Careers
            </h1>
            <p className="text-sm sm:text-base font-semibold text-gray-700 dark:text-green-100">
              No positions are currently available.
            </p>
            <p className="text-xs sm:text-sm text-gray-600 dark:text-green-200/75 leading-relaxed max-w-md mx-auto">
              There are no open departmental roles at this time. You can explore available university-wide positions and opportunities on the official FUTO website.
            </p>
          </div>

          <div className="pt-2">
            <a
              href="https://futo.edu.ng"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#138601] hover:bg-[#0f6c01] text-white text-xs sm:text-sm font-semibold shadow-xs transition-colors"
            >
              <span>Explore Positions on FUTO Site</span>
              <ExternalLink className="w-4 h-4" />
            </a>
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
};

export default Careers;
