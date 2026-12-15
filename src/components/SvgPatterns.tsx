import React from 'react';

export const SvgPatterns: React.FC = () => {
  return (
    <svg className="absolute w-0 h-0 pointer-events-none" aria-hidden="true">
      <defs>
        {/* 1. Productive: Stipple Dot Pattern */}
        <pattern id="svg-pat-prod" patternUnits="userSpaceOnUse" width="8" height="8">
          <circle cx="2" cy="2" r="1.2" fill="#10b981" />
          <circle cx="6" cy="6" r="1.2" fill="#10b981" />
        </pattern>

        {/* 2. Rest: 45° Diagonal Hatching */}
        <pattern id="svg-pat-rest" patternUnits="userSpaceOnUse" width="8" height="8" patternTransform="rotate(45)">
          <line x1="0" y1="0" x2="0" y2="8" stroke="#8b5cf6" strokeWidth="2.5" />
        </pattern>

        {/* 3. Leisure / Ent: Circular Dot-Matrix */}
        <pattern id="svg-pat-ent" patternUnits="userSpaceOnUse" width="10" height="10">
          <circle cx="5" cy="5" r="2" fill="#f43f5e" />
        </pattern>

        {/* 4. Necessary: Reverse -45° Crosshatch */}
        <pattern id="svg-pat-nec" patternUnits="userSpaceOnUse" width="8" height="8" patternTransform="rotate(-45)">
          <line x1="0" y1="0" x2="0" y2="8" stroke="#f59e0b" strokeWidth="2" />
          <line x1="0" y1="0" x2="8" y2="0" stroke="#f59e0b" strokeWidth="2" />
        </pattern>

        {/* 5. Critical / Alert: Vertical Ruled Bars */}
        <pattern id="svg-pat-alert" patternUnits="userSpaceOnUse" width="6" height="6">
          <line x1="2" y1="0" x2="2" y2="6" stroke="#ef4444" strokeWidth="2" />
        </pattern>

        {/* 6. Neutral: Micro-Stippling */}
        <pattern id="svg-pat-neut" patternUnits="userSpaceOnUse" width="5" height="5">
          <circle cx="2.5" cy="2.5" r="0.9" fill="#64748b" />
        </pattern>

        {/* Tactile Missed Pattern: Red hatched bars */}
        <pattern id="svg-pat-missed" patternUnits="userSpaceOnUse" width="6" height="6" patternTransform="rotate(45)">
          <line x1="0" y1="0" x2="0" y2="6" stroke="#FF0000" strokeWidth="2" />
        </pattern>

        {/* Tactile Before-Creation Pattern: Cross indicator */}
        <pattern id="svg-pat-before" patternUnits="userSpaceOnUse" width="10" height="10">
          <line x1="2" y1="2" x2="8" y2="8" stroke="#ef4444" strokeWidth="1.2" />
          <line x1="8" y1="2" x2="2" y2="8" stroke="#ef4444" strokeWidth="1.2" />
        </pattern>
      </defs>
    </svg>
  );
};
