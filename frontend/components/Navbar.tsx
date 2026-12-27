import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { BoltIcon, MagnifyingGlassIcon } from '@heroicons/react/24/outline';
import { useTranslation } from 'react-i18next';
import PomodoroTimer from './Shared/PomodoroTimer';
import UniversalSearch from './UniversalSearch/UniversalSearch';
import NotificationsDropdown from './Notifications/NotificationsDropdown';
import FocusChip from './Focus/FocusChip';
import { getAssetPath } from '../config/paths';
import { getFeatureFlags } from '../utils/featureFlags';
import { setUserTimezone } from '../utils/dateUtils';
import { fetchProfile as fetchProfileFromService } from '../utils/profileService';
import { refreshBillingStatus } from '../utils/billingService';
import { toggleCapture, useCaptureUi } from '../utils/captureUi';

// The slim bar floating over the page. Phones have no sidebar, so theirs also
// holds the logo; adding things and the account are in PhoneBar there.
const Navbar: React.FC<{ isDarkMode: boolean }> = ({ isDarkMode }) => {
    const { t } = useTranslation();
    const [isMobileSearchOpen, setIsMobileSearchOpen] = useState(false);
    const [pomodoroEnabled, setPomodoroEnabled] = useState(false); // Off until turned on in Settings
    const { open: captureOpen } = useCaptureUi();
    // Dispatch event when mobile search state changes
    useEffect(() => {
        window.dispatchEvent(
            new CustomEvent('mobileSearchToggle', {
                detail: { isOpen: isMobileSearchOpen },
            })
        );
    }, [isMobileSearchOpen]);

    // Pages open Universal Search with an openUniversalSearch event; on
    // phones that means showing the navbar search bar.
    useEffect(() => {
        const handleOpenSearch = () => {
            if (window.innerWidth < 768) setIsMobileSearchOpen(true);
        };
        window.addEventListener('openUniversalSearch', handleOpenSearch);
        return () =>
            window.removeEventListener('openUniversalSearch', handleOpenSearch);
    }, []);

    // Listen for close mobile search events
    useEffect(() => {
        const handleCloseMobileSearch = () => {
            setIsMobileSearchOpen(false);
        };

        window.addEventListener('closeMobileSearch', handleCloseMobileSearch);

        return () => {
            window.removeEventListener(
                'closeMobileSearch',
                handleCloseMobileSearch
            );
        };
    }, []);

    // Fetch user's pomodoro setting and feature flags
    useEffect(() => {
        const loadProfile = async () => {
            try {
                const profile = await fetchProfileFromService();
                setPomodoroEnabled(
                    profile.features?.pomodoro_enabled !== undefined
                        ? profile.features.pomodoro_enabled
                        : false
                );
                if (profile.timezone) {
                    setUserTimezone(profile.timezone);
                }
            } catch (error) {
                console.error('Error fetching profile:', error);
            }
        };

        const fetchFlags = async () => {
            const flags = await getFeatureFlags();
            if (flags.hosted) {
                refreshBillingStatus().catch(() => {});
            }
        };

        loadProfile();
        fetchFlags();

        // Listen for Pomodoro setting changes from ProfileSettings
        const handlePomodoroSettingChange = (event: CustomEvent) => {
            setPomodoroEnabled(event.detail.enabled);
        };

        window.addEventListener(
            'pomodoroSettingChanged',
            handlePomodoroSettingChange as EventListener
        );

        return () => {
            window.removeEventListener(
                'pomodoroSettingChanged',
                handlePomodoroSettingChange as EventListener
            );
        };
    }, []);

    return (
        <header className="relative z-30 has-[[data-testid=universal-search][data-state=open]]:z-50 mx-[6px] mt-[6px] flex-shrink-0 rounded-nav border border-gray-200 bg-white text-gray-900 shadow-sm phone:ml-0 dark:border-gray-700 dark:bg-gray-900 dark:text-white">
            <div className="flex h-[54px] items-center gap-1 px-2">
                {/* Phones have no sidebar, so the logo lives here. */}
                <Link
                    to="/"
                    className="flex h-11 w-11 items-center justify-center phone:hidden"
                    aria-label="Tasks"
                    data-testid="navbar-logo"
                >
                    <img
                        src={getAssetPath('icon-logo.png')}
                        alt=""
                        className="h-7 w-7 rounded-md"
                    />
                </Link>
                <div className="hidden min-w-0 flex-1 md:flex">
                    <UniversalSearch />
                </div>
                <div className="ml-auto flex flex-shrink-0 items-center gap-1">
                    <FocusChip />
                    {/* Mobile search toggle button */}
                    <button
                        onClick={() =>
                            setIsMobileSearchOpen(!isMobileSearchOpen)
                        }
                        className="md:hidden flex h-11 w-11 items-center justify-center rounded-item text-gray-600 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-gray-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                        aria-label={t('navigation.toggleSearch')}
                        title={t('navigation.search')}
                    >
                        <MagnifyingGlassIcon className="h-5 w-5" />
                    </button>

                    <button
                        type="button"
                        onClick={() => toggleCapture('inbox')}
                        aria-haspopup="dialog"
                        aria-expanded={captureOpen}
                        data-testid="capture-navbar-button"
                        className="hidden h-9 w-9 items-center justify-center rounded-item text-gray-600 transition-colors duration-fast hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-gray-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 phone:flex"
                        aria-label={t('navigation.quickInboxCapture')}
                        title={t('navigation.quickInboxCapture')}
                    >
                        <BoltIcon className="h-5 w-5" />
                    </button>
                    {pomodoroEnabled && <PomodoroTimer />}

                    <NotificationsDropdown isDarkMode={isDarkMode} />
                </div>
            </div>

            {/* Mobile search bar - toggleable on mobile with fade animation */}
            <div
                className={`md:hidden border-t border-gray-200 dark:border-gray-700 px-4 overflow-hidden transition-all duration-300 ease-in-out ${
                    isMobileSearchOpen
                        ? 'max-h-20 rounded-b-nav py-2 opacity-100'
                        : 'max-h-0 py-0 opacity-0'
                }`}
            >
                <UniversalSearch />
            </div>
        </header>
    );
};

export default Navbar;
