export type ThemePreference = 'light' | 'dark' | 'system';

/**
 * The theme chosen on this device. No stored value means it follows the
 * system. This, not the profile on the server, is what the app is showing.
 */
export const getThemePreference = (): ThemePreference => {
    const stored = localStorage.getItem('isDarkMode');
    if (stored === null) return 'system';
    return stored === 'true' ? 'dark' : 'light';
};
