import React, { useState, useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { useTheme } from '../../context/ThemeContext';
import DesktopNav from './DesktopNav';
import MobileNav from './MobileNav';
import ResourcesOverlay from './ResourcesOverlay';
import logoLight from '../../assets/full-logo-light.png';
import logoDark from '../../assets/full-logo-dark.png';
import ScrollToTopLink from '../ScrollToTopLink';
import { FiMenu, FiX } from 'react-icons/fi';
import AnnouncementTicker from './AnnouncementTicker';

const Navbar = () => {
  const { theme, toggleTheme } = useTheme();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [desktopResourcesOpen, setDesktopResourcesOpen] = useState(false);
  const [mobileResourcesOpen, setMobileResourcesOpen] = useState(false);
  const [isScrolled, setIsScrolled] = useState(false);

  const location = useLocation();
  const hasTransparentHero =
    location.pathname === '/' || location.pathname === '/about/nacos-executives';

  useEffect(() => {
    const handleScroll = () => {
      setIsScrolled(window.scrollY > 40);
    };
    handleScroll();
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, [location.pathname]);

  useEffect(() => {
    setMobileNavOpen(false);
    document.body.style.overflow = 'auto';
  }, [location.pathname]);

  useEffect(() => {
    document.body.style.overflow = mobileNavOpen ? 'hidden' : 'auto';
    return () => {
      document.body.style.overflow = 'auto';
    };
  }, [mobileNavOpen]);

  const isHeroTransparent = hasTransparentHero && !isScrolled;

  const toggleDesktopResources = () => {
    setDesktopResourcesOpen(!desktopResourcesOpen);
    document.body.style.overflow = desktopResourcesOpen ? 'auto' : 'hidden';
  };

  const toggleMobileResources = () => {
    setMobileResourcesOpen(!mobileResourcesOpen);
    document.body.style.overflow = mobileResourcesOpen ? 'auto' : 'hidden';
  };

  const closeAllMenus = () => {
    setMobileNavOpen(false);
    document.body.style.overflow = 'auto';
  };

  return (
    <>
      <header
        className={`top-0 left-0 right-0 z-50 w-full transition-all duration-300 ${
          hasTransparentHero ? 'fixed' : 'sticky'
        } ${
          isHeroTransparent
            ? 'bg-transparent border-b border-transparent shadow-none text-white'
            : theme === 'light'
            ? 'bg-white/95 backdrop-blur-md border-b border-gray-200 text-black shadow-[var(--shadow-sm)]'
            : 'bg-[#083002]/95 backdrop-blur-md border-b border-[#138601]/25 text-white shadow-[var(--shadow-sm)]'
        }`}
      >
        <AnnouncementTicker />
        <div className="flex items-center justify-between h-16 site-container w-full">
          <div className="flex items-center flex-shrink-0">
            <ScrollToTopLink to="/" className="flex items-center">
              <img
                src={isHeroTransparent || theme === 'dark' ? logoDark : logoLight}
                alt="NACOS FUTO Logo"
                className="h-7 md:h-9 w-auto object-contain transition-all duration-300"
              />
            </ScrollToTopLink>
          </div>
          <div className="flex-1 hidden md:flex items-center">
            <DesktopNav
              toggleResources={toggleDesktopResources}
              toggleDarkMode={toggleTheme}
              darkMode={theme === 'dark'}
              theme={theme}
              isHeroTransparent={isHeroTransparent}
            />
          </div>
          <button
            onClick={() => setMobileNavOpen(!mobileNavOpen)}
            className={`md:hidden p-2 rounded cursor-pointer transition-colors ${
              isHeroTransparent
                ? 'text-white hover:bg-white/10'
                : theme === 'light'
                ? 'text-black hover:bg-gray-100 hover:text-[#138601]'
                : 'text-white hover:bg-white/10'
            }`}
            aria-label="Toggle mobile menu"
          >
            {mobileNavOpen ? <FiX size={24} /> : <FiMenu size={24} />}
          </button>
        </div>
      </header>

      <MobileNav
        isOpen={mobileNavOpen}
        closeMenu={closeAllMenus}
        toggleResourcesOverlay={toggleMobileResources}
        isResourcesOpen={mobileResourcesOpen}
        toggleDarkMode={toggleTheme}
        darkMode={theme === 'dark'}
      />

      <ResourcesOverlay
        isOpen={desktopResourcesOpen}
        closeOverlay={toggleDesktopResources}
      />
    </>
  );
};

export default Navbar;
