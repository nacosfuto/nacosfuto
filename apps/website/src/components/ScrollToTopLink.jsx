import React from 'react';
import { NavLink } from 'react-router-dom';
import { scrollToTarget } from '@nacos/animations';

const ScrollToTopLink = ({ to, children, style, className, onClick, ...props }) => {
  const handleClick = (e) => {
    scrollToTarget(0, { immediate: true });
    if (onClick) onClick(e);
  };

  return (
    <NavLink to={to} onClick={handleClick} style={style} className={className} {...props}>
      {children}
    </NavLink>
  );
};

export default ScrollToTopLink;
