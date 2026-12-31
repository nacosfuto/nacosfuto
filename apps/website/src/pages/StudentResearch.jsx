import React from "react";
import Navbar from "../components/Nav/Navbar";
import Footer from "../components/Footer";
import ScrollToTopLink from "../components/ScrollToTopLink";
import {
  FiExternalLink,
  FiBookOpen,
  FiCompass,
  FiLayers,
  FiArrowRight,
  FiClock,
} from "react-icons/fi";
import { Reveal } from "@nacos/animations";

const FUTO_RESEARCH_URL = "https://futo.edu.ng/research/";

const highlights = [
  {
    title: "FUTO Research & Innovation Hub",
    description:
      "Explore the Center for Research, Innovation and Development (CRID), multidisciplinary research centers, and university-wide initiatives.",
    icon: FiCompass,
  },
  {
    title: "Grants & Publications",
    description:
      "Discover active research grants, scholarly publications, library e-resources, and academic publishing opportunities across FUTO.",
    icon: FiBookOpen,
  },
  {
    title: "Departmental Computing Tracks",
    description:
      "Learn about Computer Science research areas in AI, Cybersecurity, Distributed Systems, and Data Engineering while our student portal launches.",
    icon: FiLayers,
  },
];

const StudentResearch = () => {
  return (
    <div className="min-h-screen flex flex-col bg-white dark:bg-[#041801] text-black dark:text-white transition-colors duration-300">
      <Navbar />

      <main className="flex-grow">
        {/* Hero / Main Callout Section */}
        <section className="relative py-16 lg:py-24 bg-white dark:bg-[#041801] border-b border-gray-200/80 dark:border-[#138601]/20">
          <div className="site-container max-w-4xl">
            <Reveal y={20} className="text-center space-y-6">
              <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-green-50 dark:bg-[#083002] border border-[#138601]/25 text-[#138601] dark:text-[#4bd043] text-xs font-bold uppercase tracking-wider">
                <FiClock className="w-3.5 h-3.5" />
                <span>Student Research Hub • Coming Soon</span>
              </div>

              <h1 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold text-black dark:text-white tracking-tight leading-tight">
                Student Research at{" "}
                <span className="text-[#138601] dark:text-[#4bd043]">
                  NACOS FUTO
                </span>
              </h1>

              <p className="text-base sm:text-lg text-gray-700 dark:text-gray-300 leading-relaxed max-w-2xl mx-auto">
                We are currently building our dedicated Student Research
                showcase to highlight undergraduate papers, final-year projects,
                and computing innovations from FUTO students. While you wait,
                check out active research opportunities, centers, and
                publications directly on the official FUTO website.
              </p>

              <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-3.5">
                <a
                  href={FUTO_RESEARCH_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-primary inline-flex items-center justify-center gap-2 px-6 py-3 bg-[#138601] hover:bg-[#0f6c01] text-white font-semibold text-sm rounded-[var(--radius-button)] shadow-[var(--shadow-xs)] hover:shadow-[var(--shadow-sm)] transition-all duration-300 active:scale-[0.99] cursor-pointer min-h-[46px] w-full sm:w-auto"
                >
                  <span>Explore Research on FUTO Website</span>
                  <FiExternalLink className="w-4 h-4" />
                </a>

                <ScrollToTopLink
                  to="/research"
                  className="inline-flex items-center justify-center gap-2 px-6 py-3 bg-gray-50 dark:bg-[#083002] hover:bg-gray-100 dark:hover:bg-[#0d4603] text-gray-900 dark:text-white border border-gray-200 dark:border-[#138601]/40 font-semibold text-sm rounded-[var(--radius-button)] transition-all duration-300 min-h-[46px] w-full sm:w-auto"
                >
                  <span>Departmental Research Overview</span>
                  <FiArrowRight className="w-4 h-4 text-[#138601] dark:text-[#4bd043]" />
                </ScrollToTopLink>
              </div>
            </Reveal>
          </div>
        </section>

        {/* What You Can Explore Meanwhile */}
        <section className="py-14 lg:py-20 bg-gray-50/70 dark:bg-[#062402]/40">
          <div className="site-container">
            <Reveal y={16} className="text-center max-w-2xl mx-auto mb-10">
              <h2 className="text-2xl sm:text-3xl font-extrabold text-black dark:text-white tracking-tight">
                While You Wait, Explore{" "}
                <span className="text-[#138601] dark:text-[#4bd043]">
                  FUTO Research
                </span>
              </h2>
              <p className="mt-2.5 text-sm sm:text-base text-gray-600 dark:text-gray-300">
                Stay connected with ongoing academic research, grants, and
                innovation programs across the Federal University of Technology,
                Owerri.
              </p>
            </Reveal>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {highlights.map((item) => {
                const Icon = item.icon;
                return (
                  <Reveal
                    key={item.title}
                    y={20}
                    className="p-6 rounded-[var(--radius-card)] bg-white dark:bg-[#083002] border border-gray-200 dark:border-[#138601]/30 shadow-[var(--shadow-xs)] flex flex-col justify-between space-y-4"
                  >
                    <div className="space-y-3">
                      <div className="w-11 h-11 rounded-xl bg-green-50 dark:bg-[#041801] border border-[#138601]/20 text-[#138601] dark:text-[#4bd043] flex items-center justify-center">
                        <Icon className="w-5 h-5" />
                      </div>
                      <h3 className="text-base sm:text-lg font-bold text-black dark:text-white">
                        {item.title}
                      </h3>
                      <p className="text-sm text-gray-600 dark:text-gray-300 leading-relaxed">
                        {item.description}
                      </p>
                    </div>
                  </Reveal>
                );
              })}
            </div>

            <Reveal y={16} className="mt-10 text-center">
              <div className="inline-flex flex-col sm:flex-row items-center gap-3 p-5 sm:px-7 rounded-2xl bg-white dark:bg-[#083002] border border-gray-200 dark:border-[#138601]/30 shadow-xs">
                <p className="text-sm text-gray-700 dark:text-gray-200">
                  Have a student research project or publication you want
                  featured when we launch?
                </p>
                <ScrollToTopLink
                  to="/contact"
                  className="inline-flex items-center gap-1.5 text-sm font-bold text-[#138601] dark:text-[#4bd043] hover:underline shrink-0"
                >
                  <span>Reach out to NACOS FUTO</span>
                  <FiArrowRight className="w-4 h-4" />
                </ScrollToTopLink>
              </div>
            </Reveal>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
};

export default StudentResearch;
