// Shared Tailwind classes for form controls, so every dropdown and field in
// the app looks the same. The fills are translucent tints rather than borders,
// which keeps them visible on any surface (page, card or modal) in both modes.
const control =
    'rounded-lg bg-black/[0.04] dark:bg-white/[0.07] text-sm text-gray-900 dark:text-gray-100 placeholder-gray-400 dark:placeholder-gray-500 transition-colors hover:bg-black/[0.06] dark:hover:bg-white/[0.1] focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-50 disabled:cursor-not-allowed';

export const FORM = {
    input: `${control} px-3 py-2`,
    // The arrow comes from the base `select` style in tailwind.css.
    select: `${control} appearance-none cursor-pointer py-2 pl-3 pr-9`,
    textarea: `${control} px-3 py-2`,
    // A button that opens a menu or picker and shows the chosen value.
    trigger: `${control} inline-flex w-full items-center justify-between gap-2 px-3 py-2 text-left`,
    label: 'block text-sm font-medium text-gray-700 dark:text-gray-300',
};

export type ButtonVariant = 'primary' | 'secondary' | 'danger' | 'ghost';

const BUTTON_VARIANTS: Record<ButtonVariant, string> = {
    primary:
        'bg-blue-600 text-white hover:bg-blue-700 focus-visible:ring-blue-500',
    secondary:
        'bg-gray-100 text-gray-800 hover:bg-gray-200 focus-visible:ring-blue-500 dark:bg-gray-700 dark:text-gray-100 dark:hover:bg-gray-600',
    danger: 'bg-red-600 text-white hover:bg-red-700 focus-visible:ring-red-500',
    ghost: 'text-gray-600 hover:bg-gray-100 hover:text-gray-900 focus-visible:ring-blue-500 dark:text-gray-300 dark:hover:bg-gray-700 dark:hover:text-gray-100',
};

// The one button style. Use <Button> where a button fits, and this for links
// that should look like one.
export const buttonClass = (variant: ButtonVariant = 'primary'): string =>
    `inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-gray-900 disabled:cursor-not-allowed disabled:opacity-50 ${BUTTON_VARIANTS[variant]}`;
