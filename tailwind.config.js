/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    screens: { sm: "640px", md: "768px", lg: "1024px", xl: "1080px", "2xl": "1536px" },
    extend: {
      fontFamily: {
        serif: ['"Instrument Serif"', 'Georgia', 'serif'],
        sans: ['"Inter Tight"', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'monospace'],
      },
      colors: {
        paper: {
          light: 'var(--bg-paper)',
          cream: 'var(--card-paper)',
          dark: 'var(--bg-paper)',
          card: 'var(--card-paper)',
          darkcard: 'var(--card-paper)',
          darksub: 'var(--card-paper)',
          inset: 'var(--paper-inset)',
          hover: 'var(--paper-hover)',
          track: 'var(--paper-track)',
          action: 'var(--paper-action)',
          'action-hover': 'var(--paper-action-hover)',
        },
        ink: {
          primary: 'var(--ink-primary)',
          secondary: 'var(--ink-secondary)',
          muted: 'var(--ink-muted)',
          darkprimary: 'var(--ink-primary)',
          darksecondary: 'var(--ink-secondary)',
          darkmuted: 'var(--ink-muted)',
          gold: '#B45309',
          goldlight: '#D97706',
        },
        status: {
          cyan: '#00CFE8',
          red: '#E11D48',
        },
        category: {
          prod: '#10B981',
          rest: '#8B5CF6',
          ent: '#F43F5E',
          nec: '#C2410C',
          alert: '#EF4444',
          neut: '#64748B',
        }
      },
      boxShadow: {
        'luxury-card': '0 0 0 1px rgba(0, 0, 0, 0.08), 0 2px 5px rgba(0, 0, 0, 0.04), 0 14px 32px -4px rgba(28, 25, 23, 0.10)',
        'luxury-card-hover': '0 0 0 1px rgba(0, 0, 0, 0.12), 0 6px 16px -2px rgba(0, 0, 0, 0.06), 0 22px 44px -6px rgba(28, 25, 23, 0.14)',
        'luxury-dark': '0 0 0 1px rgba(255, 255, 255, 0.08), 0 4px 24px -2px rgba(0, 0, 0, 0.7)',
        'luxury-dark-hover': '0 0 0 1px rgba(255, 255, 255, 0.14), 0 8px 36px -2px rgba(0, 0, 0, 0.85), 0 0 20px rgba(0, 207, 232, 0.08)',
        'halo-cyan': '0 0 16px rgba(0, 207, 232, 0.35)',
        'halo-gold': '0 0 16px rgba(217, 119, 6, 0.25)',
        'halo-red': '0 0 16px rgba(225, 29, 72, 0.3)',
      }
    },
  },
  plugins: [],
}
