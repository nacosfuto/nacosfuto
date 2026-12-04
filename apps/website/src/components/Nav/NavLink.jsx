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
      ? 'text-white font-semibold hover:text-white'
      : 'text-white/90 font-semibold hover:text-white';
  } else if (isActive) {
    colorClasses = 'text-[#138601] dark:text-[#4bd043] font-semibold';
  } else {
    colorClasses = className ? className : 'text-black dark:text-gray-200 font-semibold hover:text-[#138601] dark:hover:text-[#4bd043]';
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