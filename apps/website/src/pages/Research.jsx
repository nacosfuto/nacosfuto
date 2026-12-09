import React from "react";
import Navbar from "../components/Nav/Navbar";
import Footer from "../components/Footer";
import { FiCpu, FiDatabase, FiShield, FiLayers } from "react-icons/fi";
import ScrollToTopLink from "../components/ScrollToTopLink";
import { getCloudinaryAssetUrl } from "@nacos/media";
import { Reveal } from "@nacos/animations";

const researchImageFallback =
  "https://res.cloudinary.com/a2mmcttn/image/upload/v1788569339/nacos/gallery/research.jpg";

const researchAreas = [
  {
    title: "Artificial Intelligence & Machine Learning",
    description:
      "Neural architectures, computer vision, natural language processing for low-resource languages, and predictive analytics.",
    icon: FiCpu,
  },
  {
    title: "Cybersecurity & Cryptographic Systems",
    description:
      "Network defense mechanisms, intrusion detection systems, blockchain consensus, and threat intelligence.",
    icon: FiShield,
  },
  {
    title: "Distributed Systems & Cloud Computing",
    description:
      "High-throughput microservices, edge computing, distributed consensus algorithms, and fault-tolerant cloud architectures.",
    icon: FiLayers,
  },
  {
    title: "Data Engineering & Knowledge Graphs",
    description:
      "Big data pipelines, graph databases, semantic web architectures, and distributed querying engines.",
    icon: FiDatabase,
  },
];

const pathways = [
  {
    title: "Undergraduate Research & Final Year Projects",
    description:
      "Direct mentorship by departmental faculty on applied software engineering and computing research projects.",
  },
  {
    title: "Postgraduate Programmes (PGD, M.Sc, Ph.D)",
    description:
      "Structured postgraduate research programmes advancing foundational and applied computer science.",
  },
  {
    title: "Industry Partnerships & Tech Transfer",
    description:
      "Collaborate with faculty and student researchers on real-world software systems and R&D initiatives.",
  },
];

const Research = () => {
  const researchImage =
    getCloudinaryAssetUrl("research") || researchImageFallback;

  return (
    <div className="min-h-screen flex flex-col bg-white dark:bg-[#041801] text-black dark:text-white transition-colors duration-300">
      <Navbar />

      <main className="flex-grow">
        {/* Hero Section */}
        <section className="relative py-16 lg:py-24 bg-white dark:bg-[#041801] border-b border-gray-200/80 dark:border-[#138601]/20">
          <div className="site-container">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 items-center">
              <Reveal y={20}>
                <h1 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold mb-5 text-black dark:text-white tracking-tight leading-tight">
                  Research &{" "}
                  <span className="text-[#138601] dark:text-[#4bd043]">
                    Innovation Hub
                  </span>
                </h1>
                <p className="text-base sm:text-lg text-gray-700 dark:text-gray-300 mb-8 leading-relaxed">
                  Advancing the frontiers of computing sciences through academic
                  research, student innovation, and practical software solutions
                  addressing local and global challenges.
                </p>
                <ScrollToTopLink
                  to="/contact"
                  className="btn-primary inline-flex items-center justify-center px-6 py-2.5 bg-[#138601] hover:bg-[#0f6c01] text-white font-medium tracking-[-0.005em] text-sm rounded-[var(--radius-button)] shadow-[var(--shadow-xs)] hover:shadow-[var(--shadow-sm)] transition-all duration-300 active:scale-[0.99] cursor-pointer min-h-[44px]"
                >
                  Collaborate With Us
                </ScrollToTopLink>
              </Reveal>

              <Reveal
                y={24}
                className="rounded-[var(--radius-section)] overflow-hidden shadow-[var(--shadow-sm)] border border-gray-200 dark:border-[#138601]/30 aspect-[16/10] bg-gray-100 dark:bg-[#083002]"
              >
                <img
                  src={researchImage}
                  alt="FUTO Computer Science Research"
                  className="w-full h-full object-cover object-center"
                />
              </Reveal>
            </div>
          </div>
        </section>

        {/* Research Clusters */}
        <section className="py-16 lg:py-24 bg-[#f8f9fa] dark:bg-[#061e02] border-b border-gray-200/80 dark:border-[#138601]/20">
          <div className="site-container">
            <Reveal y={20} className="text-center mb-12">
              <h2 className="text-3xl sm:text-4xl font-extrabold text-black dark:text-white tracking-tight mb-3">
                Research{" "}
                <span className="text-[#138601] dark:text-[#4bd043]">
                  Clusters
                </span>
              </h2>
              <p className="text-base text-gray-700 dark:text-gray-300 max-w-xl mx-auto leading-relaxed">
                Our research groups focus on core areas of theoretical and
                applied computer science.
              </p>
            </Reveal>

            <Reveal
              staggerSelector=".research-cluster-card"
              stagger={0.08}
              y={24}
              className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6"
            >
              {researchAreas.map((area) => {
                const Icon = area.icon;
                return (
                  <div
                    key={area.title}
                    className="research-cluster-card group bg-white dark:bg-[#083002] p-7 rounded-[var(--radius-card)] shadow-[var(--shadow-xs)] hover:shadow-[var(--shadow-md)] hover:border-[#138601]/60 dark:hover:border-[#4bd043]/60 border border-gray-200 dark:border-[#138601]/30 transform hover:-translate-y-1 transition-all duration-300 flex flex-col"
                  >
                    <div className="w-12 h-12 rounded-[var(--radius-control)] bg-[#138601]/10 dark:bg-[#138601]/25 border border-[#138601]/20 flex items-center justify-center text-[#138601] dark:text-[#4bd043] mb-5 group-hover:scale-105 transition-transform duration-300">
                      <Icon className="w-6 h-6" />
                    </div>
                    <h3 className="text-lg font-bold text-black dark:text-white mb-2 leading-snug">
                      {area.title}
                    </h3>
                    <p className="text-xs sm:text-sm text-gray-600 dark:text-gray-300 leading-relaxed">
                      {area.description}
                    </p>
                  </div>
                );
              })}
            </Reveal>
          </div>
        </section>

        {/* Research Pathways & Opportunities */}
        <section className="py-16 lg:py-24 bg-white dark:bg-[#041801]">
          <div className="site-container">
            <Reveal y={20} className="text-center mb-12">
              <h2 className="text-3xl sm:text-4xl font-extrabold text-black dark:text-white tracking-tight mb-3">
                Research{" "}
                <span className="text-[#138601] dark:text-[#4bd043]">
                  Pathways & Opportunities
                </span>
              </h2>
              <p className="text-base text-gray-700 dark:text-gray-300 max-w-xl mx-auto leading-relaxed">
                Opportunities available for students, alumni, and external
                academic or industry partners.
              </p>
            </Reveal>

            <Reveal
              staggerSelector=".research-pathway-card"
              stagger={0.08}
              y={24}
              className="grid grid-cols-1 md:grid-cols-3 gap-6 max-w-5xl mx-auto"
            >
              {pathways.map((item) => (
                <div
                  key={item.title}
                  className="research-pathway-card bg-white dark:bg-[#083002] p-7 rounded-[var(--radius-card)] shadow-[var(--shadow-xs)] hover:shadow-[var(--shadow-md)] border border-gray-200 dark:border-[#138601]/30 border-l-4 border-l-[#138601] transition-all duration-300"
                >
                  <h3 className="font-bold text-base text-black dark:text-white mb-2 leading-snug">
                    {item.title}
                  </h3>
                  <p className="text-xs sm:text-sm text-gray-600 dark:text-gray-300 leading-relaxed">
                    {item.description}
                  </p>
                </div>
              ))}
            </Reveal>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
};

export default Research;
