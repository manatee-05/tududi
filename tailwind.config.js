const defaultTheme = require('tailwindcss/defaultTheme');
const plugin = require('tailwindcss/plugin');

// Theme colors are defined as RGB channels in frontend/styles/tailwind.css.
const themeColor = (name) => `rgb(var(--${name}) / <alpha-value>)`;
const scale = (name, steps) =>
  Object.fromEntries(steps.map((step) => [step, themeColor(`${name}-${step}`)]));

/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: 'class',
  content: [
    './frontend/**/*.{js,ts,jsx,tsx}', // Your React components
    './app/views/**/*.erb', // Any .erb templates that might remain
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter Variable', ...defaultTheme.fontFamily.sans],
        heading: ['Outfit Variable', 'Inter Variable', ...defaultTheme.fontFamily.sans],
      },
      colors: {
        gray: scale('gray', [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950]),
        blue: scale('blue', [400, 500, 600, 700]),
        // The dot in the Tasks mark.
        brand: themeColor('brand'),
      },
      // Button blue is too dark to read as text on dark cards.
      textColor: {
        blue: { 500: themeColor('blue-text'), 600: themeColor('blue-text') },
      },
      // Desktop scales rem down to 90%, so these keep a floor in pixels.
      fontSize: {
        xs: ['max(0.75rem, 12px)', { lineHeight: '1.2rem' }],
        sm: ['max(0.875rem, 14px)', { lineHeight: '1.4rem' }],
      },
      spacing: {
        sidebar: 'var(--sidebar-width, 22rem)',
        rail: '3.5rem',
      },
      keyframes: {
        'scale-in': {
          '0%': { transform: 'scale(0.8)', opacity: '0.5' },
          '50%': { transform: 'scale(1.1)' },
          '100%': { transform: 'scale(1)', opacity: '1' },
        },
        'fade-in': {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' },
        },
        'inbox-row-in': {
          '0%': { opacity: '0', transform: 'translateY(-5px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        'inbox-detach': {
          '0%': { transform: 'scale(0.985)', boxShadow: '0 0 0 rgba(0,0,0,0)' },
          '100%': { transform: 'scale(1)' },
        },
      },
      animation: {
        'scale-in': 'scale-in 0.3s ease-out',
        'fade-in': 'fade-in 0.15s ease-out',
        'inbox-row-in': 'inbox-row-in 0.22s ease-out',
        'inbox-detach': 'inbox-detach 0.28s cubic-bezier(0.2, 0.8, 0.2, 1)',
      },
    },
  },
  plugins: [
    // Controls that only show on hover stay visible on touch screens.
    plugin(({ addVariant }) => addVariant("touch", "@media (hover: none)")),
  ],
}
