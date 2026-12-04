import React from "react";
import { Outlet, useLocation } from "react-router-dom";
import Navbar from "./Navbar";
import Footer from "./Footer";
import { FadeIn } from "@nacos/animations";

export const Layout = () => {
  const location = useLocation();
  
  // Only the course video player (/courses/:id/learn) uses the specialized full-viewport layout
  const isCoursePlayerView = Boolean(
    location.pathname.match(/^\/courses\/[^/]+\/learn(\/.*)?$/)
  );

  if (isCoursePlayerView) {
    return (
      <div className="h-[100dvh] max-h-[100dvh] w-full overflow-hidden bg-[#f8fafc] text-gray-900 flex flex-col font-sans">
        <Outlet />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-white dark:bg-[#000000] text-gray-900 dark:text-white flex flex-col font-sans selection:bg-[#0056D2] selection:text-white transition-colors duration-300">
      {/* Standard Top Navigation Bar */}
      <Navbar />

      {/* Main Content Area */}
      <main className="flex-1 w-full flex flex-col">
        <FadeIn immediate key={location.pathname} y={8} duration={0.22} className="flex-1 flex flex-col">
          <Outlet />
        </FadeIn>
      </main>

      {/* Modern Footer */}
      <Footer />
    </div>
  );
};

export default Layout;
