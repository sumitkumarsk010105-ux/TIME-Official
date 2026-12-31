import React from 'react';

interface TimeLogoProps {
  className?: string;
  decorative?: boolean;
  label?: string;
  accentColor?: string;
}

export const TimeLogo: React.FC<TimeLogoProps> = ({
  className = 'h-9 w-9 text-[var(--ink-primary)]',
  decorative = false,
  label = 'TIME Logo',
  accentColor = '#F4B144',
}) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 100 100"
    fill="none"
    className={`select-none ${className}`}
    role={decorative ? undefined : 'img'}
    aria-hidden={decorative ? true : undefined}
    aria-label={decorative ? undefined : label}
  >
    {/* Subtle outer dial halo */}
    <circle cx="50" cy="50" r="46" stroke={accentColor} strokeWidth="1.5" strokeOpacity="0.22" />
    {/* Primary open bezel arc */}
    <path
      d="M55 91.7A42 42 0 1 1 91.9 53"
      stroke={accentColor}
      strokeWidth="8.5"
      strokeLinecap="round"
    />
    {/* Precision checkmark */}
    <path
      d="M59 73.5 68.5 83 90 63"
      stroke={accentColor}
      strokeWidth="9"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    {/* Cardinal ticks */}
    <g stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeOpacity="0.88">
      <line x1="50" y1="16.5" x2="50" y2="21.5" />
      <line x1="83.5" y1="50" x2="78.5" y2="50" />
      <line x1="50" y1="83.5" x2="50" y2="78.5" />
      <line x1="16.5" y1="50" x2="21.5" y2="50" />
    </g>
    {/* Hands */}
    <path d="M50 29V50L69 39" stroke="currentColor" strokeWidth="6.6" strokeLinecap="round" strokeLinejoin="round" />
    <circle cx="50" cy="50" r="5.4" fill="currentColor" />
    <circle cx="50" cy="50" r="2.1" fill={accentColor} />
  </svg>
);
