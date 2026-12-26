import React, { useState, useEffect } from 'react';

export function getInitials(name = '') {
  const parts = String(name || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export default function ContestantAvatar({
  src,
  name = '',
  className = 'w-12 h-12 rounded-[var(--radius-button)]',
  textClassName = 'text-sm',
  children = null
}) {
  const cleanSrc = typeof src === 'string' ? src.trim() : '';
  const isLegacyPlaceholder =
    !cleanSrc ||
    cleanSrc === '/default-avatar.png' ||
    cleanSrc.includes('ui-avatars.com');
  const hasUsableSrc = !isLegacyPlaceholder;
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    setHasError(false);
  }, [cleanSrc]);

  const showImage = hasUsableSrc && !hasError;

  return (
    <div
      className={`overflow-hidden border border-slate-200 shrink-0 relative ${
        showImage ? 'bg-slate-100' : 'bg-emerald-50 text-[#138601] flex items-center justify-center'
      } ${className}`}
      aria-label={name || 'Contestant'}
    >
      {showImage ? (
        <img
          src={cleanSrc}
          alt={name}
          className="w-full h-full object-cover"
          onError={() => setHasError(true)}
        />
      ) : (
        <span className={`font-bold font-display tracking-wide select-none ${textClassName}`}>
          {getInitials(name)}
        </span>
      )}
      {children}
    </div>
  );
}
