import React, { useEffect, useState } from "react";
import Navbar from "../components/Nav/Navbar";
import { getCloudinaryAssetUrl } from "@nacos/media";
import { supabase } from "@nacos/supabase";
import ScrollToTopLink from "../components/ScrollToTopLink";
import DepartmentStats from "../components/Home/DepartmentStats";
import Cards from "../components/Home/Cards";
import HomeNewsSection from "../components/Home/HomeNewsSection";
import UpcomingEvents from "../components/Home/PastEvents";
import NacosSection from "../components/Home/NacosSection";
import QuickHelpCTA from "../components/Home/QuickHelpCTA";
import TechTeamSection from "../components/TechTeamSection";
import Footer from "../components/Footer";
import HeroCarousel from "../components/Home/HeroCarousel";
import AboutSection from "../components/Home/AboutSection";
import { Reveal } from "@nacos/animations";

const alumniHomeImg = getCloudinaryAssetUrl('alumni_home') || "https://res.cloudinary.com/a2mmcttn/image/upload/v1788569286/nacos/alumni/alumni_home.jpg";

const Home = () => {
  const liveAlumniHomeImg = getCloudinaryAssetUrl('alumni_home') || alumniHomeImg;
  const [cmsContent, setCmsContent] = useState({
    hero_headline: 'Empowering the Next Generation of Computer Scientists',
    hero_subtext: "Join FUTO's vibrant CS community. Innovate, learn, and lead the future of global computing technology.",
    announcement_active: false,
    announcement_text: '',
    announcement_link: '/news',
    glance_sparkles_enabled: true
  });

  useEffect(() => {
    window.scrollTo(0, 0);
    document.body.style.overflow = "auto";

    // Load live homepage CMS from Supabase
    const loadCms = async () => {
      try {
        if (supabase) {
          const { data } = await supabase
            .from('id_card_settings')
            .select('academic_session')
            .eq('id', 'store_homepage_content')
            .maybeSingle();

          if (data?.academic_session) {
            const parsed = JSON.parse(data.academic_session);
            if (parsed && typeof parsed === 'object') {
              setCmsContent(prev => ({ ...prev, ...parsed }));
            }
          }
        }
      } catch (err) {
        console.debug('Homepage CMS fetch notice:', err);
      }
    };
    loadCms();

    const handleLocalCmsUpdate = (e) => {
      if (e?.detail && typeof e.detail === 'object') {
        setCmsContent(prev => ({ ...prev, ...e.detail }));
      }
    };
    window.addEventListener('nacos_homepage_cms_updated', handleLocalCmsUpdate);

    let channel = null;
    if (supabase) {
      channel = supabase
        .channel('homepage_cms_realtime')
        .on(
          'postgres_changes',
          {
            event: '*',
            schema: 'public',
            table: 'id_card_settings',
            filter: 'id=eq.store_homepage_content',
          },
          (payload) => {
            try {
              const raw = payload?.new?.academic_session;
              if (raw) {
                const parsed = JSON.parse(raw);
                if (parsed && typeof parsed === 'object') {
                  setCmsContent(prev => ({ ...prev, ...parsed }));
                }
              }
            } catch (err) {
              console.debug('Homepage CMS realtime parse notice:', err);
            }
          }
        )
        .subscribe();
    }

    return () => {
      window.removeEventListener('nacos_homepage_cms_updated', handleLocalCmsUpdate);
      if (channel && supabase) {
        supabase.removeChannel(channel);
      }
    };
  }, []);

  return (
    <div className="min-h-screen flex flex-col bg-white dark:bg-[#041801] text-black dark:text-white transition-colors duration-200">
      <Navbar />

      <main className="flex-grow">
        {/* Dynamic Database-Driven Hero Carousel */}
        <HeroCarousel cmsContent={cmsContent} />

        {/* About Us Section */}
        <AboutSection />

        {/* 1. Department at a Glance */}
        <DepartmentStats sparklesEnabled={cmsContent.glance_sparkles_enabled !== false} />

        {/* 2. NACOS Executives Section */}
        <NacosSection />

        {/* 3. Latest News & Articles */}
        <HomeNewsSection />

        {/* 4. Upcoming Events */}
        <UpcomingEvents />

        {/* 5. Academic Gateways */}
        <Cards />

        {/* 6. Alumni Section */}
        <section className="py-16 lg:py-24 bg-[#f8f9fa] dark:bg-[#061e02] border-b border-gray-200/80 dark:border-[#138601]/25 text-black dark:text-white transition-colors duration-300">
          <Reveal y={24} className="site-container text-center">
            <h2 className="text-3xl sm:text-4xl font-bold tracking-tight mb-3 text-black dark:text-white">
              Our Alumni <span className="text-[#138601] dark:text-[#4bd043]">Network</span>
            </h2>
            <p className="mb-10 text-gray-700 dark:text-gray-300 max-w-xl mx-auto text-base leading-relaxed">
              Join a network of successful graduates making waves across top global tech companies.
            </p>
            <div className="rounded-[var(--radius-section)] overflow-hidden shadow-[var(--shadow-sm)] aspect-[16/9] md:aspect-[21/9] max-h-[420px] w-full bg-gray-200 dark:bg-gray-700 relative border border-gray-200 dark:border-[#138601]/30 ring-1 ring-inset ring-black/5 dark:ring-white/10 group">
              <img src={liveAlumniHomeImg} alt="FUTO CSC Alumni Group" className="w-full h-full object-cover object-center group-hover:scale-105 transition-transform duration-700" />
              <div className="absolute inset-0 bg-black/40 flex items-center justify-center">
                <ScrollToTopLink to="/about/alumni" className="btn-secondary inline-flex items-center justify-center px-6 py-2.5 bg-white text-black hover:text-[#138601] hover:bg-[#f1f3f5] font-medium tracking-[-0.005em] text-sm rounded-[var(--radius-button)] shadow-[var(--shadow-sm)] transition-all duration-300 active:scale-[0.99] cursor-pointer min-h-[44px]">
                  Meet Our Alumni
                </ScrollToTopLink>
              </div>
            </div>
          </Reveal>
        </section>

        {/* 8. Quick Help CTA */}
        <QuickHelpCTA />

        {/* 9. Tech Team Section */}
        <TechTeamSection />
      </main>

      <Footer />
    </div>
  );
};

export default Home;
