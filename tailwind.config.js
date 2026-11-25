/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        serif: ['"Newsreader"', '"Playfair Display"', '"Cormorant Garamond"', 'Georgia', 'serif'],
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'monospace'],
      },
      colors: {
        paper: {
          light: '#EFECE6',
          cream: '#F7F4EE',
          dark: '#0B0C0E',
          card: '#FAF8F5',
          darkcard: '#16181D',
          darksub: '#21232A',
        },
        ink: {
          primary: '#141312',
          secondary: '#57534E',
          muted: '#8C857B',
          darkprimary: '#F5F4F0',
          darksecondary: '#A8A29E',
          darkmuted: '#78716C',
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
