import React from 'react';
import { useLocation } from 'react-router-dom';
import ScrollToTopLink from '../ScrollToTopLink';

/**
 * Reusable NavLink Component
 * Handles active state styling and consistent link behavior
 */
const NavLink = ({ 
  to, 
  children, 
  icon: Icon, 
  mobile = false, 
  className = '', 
  isHeroTransparent = false,
  onClick 
}) => {
  const location = useLocation();
  const isActive = location.pathname === to;

  const baseClasses = mobile 
    ? 'block py-4 text-lg'
    : 'flex items-center transition-all duration-200 font-semibold';

  let colorClasses = '';
  if (isHeroTransparent) {
    colorClasses = isActive
      ? 'bg-white/15 backdrop-blur-xs text-white px-3 py-1.5 rounded-[var(--radius-control)] border border-white/15 hover:text-white'
      : 'text-white/90 hover:text-white px-1 py-1.5';
  } else if (isActive) {
    colorClasses = 'bg-[#138601]/10 dark:bg-[#138601]/25 text-[#138601] dark:text-[#4bd043] px-3 py-1.5 rounded-[var(--radius-control)] font-semibold';
  } else {
    colorClasses = className ? className : 'text-black dark:text-gray-200 hover:text-[#138601] dark:hover:text-[#4bd043]';
  }

  return (
    <ScrollToTopLink
      to={to}
      className={`${baseClasses} ${colorClasses}`}
      onClick={onClick}
    >
      {Icon && <Icon className={`inline ${mobile ? 'mr-3' : 'mr-2'}`} />}
      {children}
    </ScrollToTopLink>
  );
};

export default NavLink;