import React from 'react';

interface TimeLogoProps {
  className?: string;
  decorative?: boolean;
  label?: string;
}

/**
 * Crisp genuine vector brand logo matching the golden clock + bottom-right checkmark emblem.
 * Uses transparent background, zero shadows/gradients, and currentColor so clock hands and
 * hour markers adapt automatically to every active theme.
 */
export const TimeLogo: React.FC<TimeLogoProps> = ({
  className = 'h-9 w-9 text-[var(--ink-primary)]',
  decorative = false,
  label = 'TIME Logo',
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
    <path
      d="M 56.4 90.0 A 40.5 40.5 0 1 1 90.4 53.0"
      stroke="#F4B144"
      strokeWidth="8.2"
      strokeLinecap="round"
    />
    <path
      d="M 58.0 73.5 L 66.8 82.2 L 85.6 64.8"
      stroke="#F4B144"
      strokeWidth="8.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <g stroke="currentColor" strokeWidth="3.8" strokeLinecap="round">
      <line x1="50" y1="16.8" x2="50" y2="21.6" />
      <line x1="83.2" y1="50" x2="78.4" y2="50" />
      <line x1="50" y1="83.2" x2="50" y2="78.4" />
      <line x1="16.8" y1="50" x2="21.6" y2="50" />
    </g>
    <g stroke="currentColor" strokeWidth="6.2" strokeLinecap="round" strokeLinejoin="round">
      <line x1="50" y1="50" x2="50" y2="29.5" />
      <line x1="50" y1="50" x2="68.5" y2="39.0" />
    </g>
    <circle cx="50" cy="50" r="5.2" fill="currentColor" />
  </svg>
);
