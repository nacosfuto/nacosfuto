import React, { lazy, Suspense } from "react";
import { BrowserRouter, Route, Routes, Navigate } from "react-router-dom";
import GSAPWrapper from "./utils/GSAPWrapper";
import { ToastContainer } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";
import { NacosAnimationProvider, PageTransition } from "@nacos/animations";

// Core Landing Pages (immediate load)
import Home from "./pages/Home";
import About from "./pages/About";
import Contact from "./pages/Contact";
import NotFound from "./pages/NotFound";
import PlaceholderPage from "./pages/PlaceholderPage";

// Lazy-loaded pages (on-demand code-splitting)
const Administration = lazy(() => import("./pages/Administration"));
const Anthems = lazy(() => import("./pages/Anthems"));
const AcademicCalendar = lazy(() => import("./pages/AcademicCalendar"));
const Gallery = lazy(() => import("./pages/Gallery"));
const NacosExecutives = lazy(() => import("./pages/NacosExecutives"));
const Research = lazy(() => import("./pages/Research"));
const StudentResearch = lazy(() => import("./pages/StudentResearch"));
const Alumni = lazy(() => import("./pages/Alumni"));
const StudentLife = lazy(() => import("./pages/StudentLife"));
const Academics = lazy(() => import("./pages/Academics"));
const Clubs = lazy(() => import("./pages/Clubs"));
const Admissions = lazy(() => import("./pages/Admissions"));
const AcademicPrograms = lazy(() => import("./pages/AcademicPrograms"));
const HowToApply = lazy(() => import("./pages/HowToApply"));
const AdmissionRequirements = lazy(() => import("./pages/AdmissionRequirements"));
const TuitionFees = lazy(() => import("./pages/TuitionFees"));
const CampusTour = lazy(() => import("./pages/CampusTour"));
const CampusClubs = lazy(() => import("./pages/CampusClubs"));
const SpiritualLife = lazy(() => import("./pages/SpiritualLife"));
const FAQsPage = lazy(() => import("./pages/FAQsPage"));
const ReportIssue = lazy(() => import("./pages/ReportIssue"));
const News = lazy(() => import("./pages/News"));
const NewsArticlePage = lazy(() => import("./pages/NewsArticlePage"));
const Resources = lazy(() => import("./pages/Resources"));
const IdVerification = lazy(() => import("./pages/IdVerification"));
const AdminHub = lazy(() => import("./pages/AdminHub"));
const HealthServices = lazy(() => import("./pages/HealthServices"));
const Events = lazy(() => import("./pages/Events"));
const YellowPages = lazy(() => import("./pages/YellowPages"));
const Careers = lazy(() => import("./pages/Careers"));
const HackathonDetail = lazy(() => import("./pages/HackathonDetail"));
const HackathonApply = lazy(() => import("./pages/HackathonApply"));
const PrivacyPolicy = lazy(() => import("./pages/PrivacyPolicy"));
const TermsOfService = lazy(() => import("./pages/TermsOfService"));

import SEOHandler from "./components/SEO/SEOHandler";

// Loading fallback component
const PageLoader = () => (
  <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#f8fafc] dark:bg-[#041801] w-full min-h-[100dvh] h-full p-4 overflow-hidden">
    <div className="flex items-center justify-center p-4">
      <img
        src="https://res.cloudinary.com/a2mmcttn/image/upload/v1791451674/DICT_Synergy_Logo.png"
        alt="Loading"
        className="w-36 h-36 sm:w-44 sm:h-44 md:w-52 md:h-52 max-w-[75vw] max-h-[75vh] object-contain animate-spin select-none pointer-events-none"
        style={{ animationDuration: '3s' }}
      />
    </div>
  </div>
);

function App() {
  return (
    <>
      <ToastContainer
        position="top-right"
        autoClose={3000}
        hideProgressBar={false}
        newestOnTop={false}
        closeOnClick
        rtl={false}
        pauseOnFocusLoss
        draggable
        pauseOnHover
        theme="colored"
      />
      <GSAPWrapper>
        <BrowserRouter>
          <NacosAnimationProvider portal="website">
            <SEOHandler />
            <Suspense fallback={<PageLoader />}>
              <PageTransition portal="website">
                <Routes>
              {/* Core Website Pages */}
              <Route path="/" element={<Home />} />
              <Route path="/about" element={<About />} />
              <Route path="/about/nacos-executives" element={<NacosExecutives />} />
              <Route path="/about/administration" element={<Administration />} />
              <Route path="/about/anthems" element={<Anthems />} />
              <Route path="/about/calendar" element={<AcademicCalendar />} />
              <Route path="/calendar" element={<Navigate to="/about/calendar" replace />} />
              <Route path="/about/gallery" element={<Gallery />} />
              <Route path="/about/alumni" element={<Alumni />} />

              {/* Academics & Programs */}
              <Route path="/academics" element={<Academics />} />
              <Route path="/programs" element={<AcademicPrograms />} />
              <Route path="/administration" element={<Administration />} />
              <Route path="/news" element={<News />} />
              <Route path="/news/:slug" element={<NewsArticlePage />} />
              <Route path="/news/article/:slug" element={<NewsArticlePage />} />
              <Route path="/resources" element={<Resources />} />
              <Route path="/resources/preview/:id" element={<Resources isPreviewPage={true} />} />
              <Route path="/resources/:id/preview" element={<Resources isPreviewPage={true} />} />
              <Route path="/resources/:levelSlug" element={<Resources />} />
              <Route path="/resources/:levelSlug/:semesterSlug" element={<Resources />} />

              {/* Admissions */}
              <Route path="/admissions" element={<Admissions />} />
              <Route path="/how-to-apply" element={<HowToApply />} />
              <Route path="/admission-requirements" element={<AdmissionRequirements />} />
              <Route path="/tuition-fees" element={<TuitionFees />} />
              <Route path="/admission-portal" element={<PlaceholderPage title="Admission Portal" />} />

              {/* Campus Life */}
              <Route path="/students" element={<StudentLife />} />
              <Route path="/campus-tour" element={<CampusTour />} />
              <Route path="/campus-clubs" element={<CampusClubs />} />
              <Route path="/clubs" element={<CampusClubs />} />
              <Route path="/events" element={<Events />} />
              <Route path="/yellow-pages" element={<YellowPages />} />
              <Route path="/spiritual-life" element={<SpiritualLife />} />

              {/* Research */}
              <Route path="/research" element={<Research />} />
              <Route path="/student-research" element={<StudentResearch />} />
              <Route path="/collaboration" element={<PlaceholderPage title="Research Collaboration" />} />
              <Route path="/research-facilities" element={<PlaceholderPage title="Research Facilities" />} />
              <Route path="/research-grants" element={<PlaceholderPage title="Research Grants" />} />

              {/* Student Resources & Guides */}
              <Route path="/student-handbook" element={<PlaceholderPage title="Student Handbook" />} />
              <Route path="/faqs" element={<FAQsPage />} />

              {/* Support & Health */}
              <Route path="/contact" element={<Contact />} />
              <Route path="/report-emergency" element={<ReportIssue />} />
              <Route path="/guidance-counselling" element={<PlaceholderPage title="Guidance & Counselling" />} />
              <Route path="/safety-alerts" element={<PlaceholderPage title="Safety Alerts" />} />
              <Route path="/health-services" element={<HealthServices />} />
              <Route path="/medical-services" element={<HealthServices />} />
              <Route path="/careers" element={<Careers />} />

              {/* Public Student ID Card Verification */}
              <Route path="/verify/id/:id" element={<IdVerification />} />

              {/* Dedicated Administrative Gateway & Control Center */}
              <Route path="/admin-hub" element={<AdminHub />} />
              <Route path="/admin-portal" element={<AdminHub />} />
              <Route path="/admin-gateway" element={<AdminHub />} />

              {/* Dedicated Hackathon Module: The Agentic Build (Office of the Director of ICT, NACOS FUTO) */}
              <Route path="/hackathons" element={<Navigate to="/hackathons/the-agentic-build" replace />} />
              <Route path="/hackathons/the-agentic-build" element={<HackathonDetail />} />
              <Route path="/hackathons/the-agentic-build/apply" element={<HackathonApply />} />
              <Route path="/hackathons/agentic-build" element={<Navigate to="/hackathons/the-agentic-build" replace />} />
              <Route path="/hackathons/agentic-build/apply" element={<Navigate to="/hackathons/the-agentic-build/apply" replace />} />
              <Route path="/hackathons/BuildXNACOS" element={<Navigate to="/hackathons/the-agentic-build" replace />} />
              <Route path="/hackathons/BuildXNACOS/apply" element={<Navigate to="/hackathons/the-agentic-build/apply" replace />} />



              {/* Legal & Data Protection (NDPA 2023) */}
              <Route path="/privacy-policy" element={<PrivacyPolicy />} />
              <Route path="/privacy" element={<Navigate to="/privacy-policy" replace />} />
              <Route path="/terms-of-service" element={<TermsOfService />} />
              <Route path="/terms" element={<Navigate to="/terms-of-service" replace />} />

              {/* 404 Not Found */}
              <Route path="*" element={<NotFound />} />
            </Routes>
              </PageTransition>
            </Suspense>
          </NacosAnimationProvider>
        </BrowserRouter>
      </GSAPWrapper>
    </>
  );
}

export default App;
