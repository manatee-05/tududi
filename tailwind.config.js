const defaultTheme = require('tailwindcss/defaultTheme');
const plugin = require('tailwindcss/plugin');

// Theme colors are defined as RGB channels in frontend/styles/tailwind.css.
const themeColor = (name) => `rgb(var(--${name}) / <alpha-value>)`;
const scale = (name, steps) =>
    Object.fromEntries(
        steps.map((step) => [step, themeColor(`${name}-${step}`)])
    );

const EASE_STANDARD = 'cubic-bezier(0.2, 0, 0, 1)';
const EASE_EXIT = 'cubic-bezier(0.3, 0, 1, 1)';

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
                heading: [
                    'Outfit Variable',
                    'Inter Variable',
                    ...defaultTheme.fontFamily.sans,
                ],
            },
            colors: {
                gray: scale(
                    'gray',
                    [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950]
                ),
                blue: scale('blue', [400, 500, 600, 700, 900]),
                red: scale('red', [400, 500]),
                // The dot in the Tasks mark.
                brand: themeColor('brand'),
            },
            // Button blue is too dark to read as text on dark cards.
            textColor: {
                blue: {
                    500: themeColor('blue-text'),
                    600: themeColor('blue-text'),
                },
            },
            // Desktop scales rem down to 90%, so these keep a floor in pixels.
            fontSize: {
                xs: ['max(0.75rem, 12px)', { lineHeight: '1.2rem' }],
                sm: ['max(0.875rem, 14px)', { lineHeight: '1.4rem' }],
            },
            spacing: {
                sidebar: 'var(--sidebar-width, 240px)',
                rail: '56px',
            },
            // Shape, breakpoint and motion values shared by every Manatee Labs
            // product (tokens/shared.json in the standards repository).
            borderRadius: {
                nav: '12px',
                item: '8px',
            },
            screens: {
                phone: '600px',
            },
            // The stock step names map onto the shared values too, so existing
            // classes such as `duration-300 ease-in-out` follow the same motion.
            transitionDuration: {
                DEFAULT: '150ms',
                200: '250ms',
                300: '250ms',
                fast: '150ms',
                base: '250ms',
                emphasized: '350ms',
            },
            transitionTimingFunction: {
                DEFAULT: EASE_STANDARD,
                out: EASE_STANDARD,
                'in-out': EASE_STANDARD,
                standard: EASE_STANDARD,
                exit: EASE_EXIT,
            },
            keyframes: {
                'toast-in': {
                    '0%': { opacity: '0', transform: 'translateY(-8px)' },
                    '100%': { opacity: '1', transform: 'translateY(0)' },
                },
                'toast-out': {
                    '0%': { opacity: '1' },
                    '100%': { opacity: '0' },
                },
                'dialog-in': {
                    '0%': { opacity: '0', transform: 'translateY(8px)' },
                    '100%': { opacity: '1', transform: 'translateY(0)' },
                },
                'sheet-in': {
                    '0%': { transform: 'translateY(100%)' },
                    '100%': { transform: 'translateY(0)' },
                },
                'notice-in': {
                    '0%': { opacity: '0', gridTemplateRows: '0fr' },
                    '100%': { opacity: '1', gridTemplateRows: '1fr' },
                },
                'scale-in': {
                    '0%': { transform: 'scale(0.8)', opacity: '0.5' },
                    '100%': { transform: 'scale(1)', opacity: '1' },
                },
                'fade-in': {
                    '0%': { opacity: '0' },
                    '100%': { opacity: '1' },
                },
                'menu-in': {
                    '0%': { opacity: '0', transform: 'translateY(-4px)' },
                    '100%': { opacity: '1', transform: 'translateY(0)' },
                },
                'inbox-row-in': {
                    '0%': { opacity: '0', transform: 'translateY(-5px)' },
                    '100%': { opacity: '1', transform: 'translateY(0)' },
                },
                'inbox-detach': {
                    '0%': {
                        transform: 'scale(0.985)',
                        boxShadow: '0 0 0 rgba(0,0,0,0)',
                    },
                    '100%': { transform: 'scale(1)' },
                },
            },
            animation: {
                'scale-in': `scale-in 250ms ${EASE_STANDARD}`,
                'fade-in': `fade-in 150ms ${EASE_STANDARD}`,
                'menu-in': `menu-in 150ms ${EASE_STANDARD}`,
                'inbox-row-in': `inbox-row-in 250ms ${EASE_STANDARD}`,
                'inbox-detach': `inbox-detach 250ms ${EASE_STANDARD}`,
                'toast-in': `toast-in 250ms ${EASE_STANDARD}`,
                'toast-out': `toast-out 150ms ${EASE_EXIT} forwards`,
                'notice-in': `notice-in 250ms ${EASE_STANDARD}`,
                'dialog-in': `dialog-in 250ms ${EASE_STANDARD}`,
                'sheet-in': `sheet-in 350ms ${EASE_STANDARD}`,
            },
        },
    },
    plugins: [
        // Controls that only show on hover stay visible on touch screens.
        plugin(({ addVariant }) => addVariant('touch', '@media (hover: none)')),
    ],
};
