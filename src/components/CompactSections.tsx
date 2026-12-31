import React from 'react';

interface Props {
  label: string;
  options: string[];
  value: string;
  onChange: (value: string) => void;
}

export function CompactSections({ label, options, value, onChange }: Props) {
  return (
    <div role="group" aria-label={label}
      className="compact-sections hidden rounded-xl border border-[var(--border-paper)] bg-paper-track p-1">
      {options.map(name => (
        <button
          key={name}
          type="button"
          aria-pressed={value === name}
          onClick={() => {
            if (name !== value) {
              onChange(name);
              window.dispatchEvent(new CustomEvent('time:quote-rotate'));
            }
          }}
          className="rounded-lg py-2 text-xs font-semibold text-ink-secondary aria-pressed:bg-paper-card aria-pressed:text-ink-primary aria-pressed:shadow-sm"
        >
          {name}
        </button>
      ))}
    </div>
  );
}
