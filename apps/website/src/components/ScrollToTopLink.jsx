import React from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { scrollToTarget } from '@nacos/animations';

const ScrollToTopLink = ({ to, children, style, className, onClick, ...props }) => {
  const location = useLocation();

  const handleClick = (e) => {
    const targetPath = typeof to === 'string' ? to.split('#')[0].split('?')[0] : to?.pathname;
    if (targetPath && targetPath === location.pathname) {
      scrollToTarget(0, { immediate: false });
    }
    if (onClick) onClick(e);
  };

  return (
    <NavLink to={to} onClick={handleClick} style={style} className={className} {...props}>
      {children}
    </NavLink>
  );
};

export default ScrollToTopLink;
