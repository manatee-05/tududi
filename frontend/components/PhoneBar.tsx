import React, { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
    CalendarDaysIcon,
    CalendarIcon,
    ClockIcon,
    PlusIcon,
    Squares2X2Icon,
    UserCircleIcon,
} from '@heroicons/react/24/outline';
import { useScreenCovered } from './Capture/useScreenCovered';
import ActivePill from './Sidebar/ActivePill';
import { useStore } from '../store/useStore';
import { openCapture, useCaptureUi } from '../utils/captureUi';

const BAR = '[data-testid="phone-bar"]';
// The on-screen keyboard takes well over this share of the window.
const KEYBOARD_SHARE = 0.25;

const useKeyboardOpen = () => {
    const [isOpen, setIsOpen] = useState(false);
    useEffect(() => {
        const viewport = window.visualViewport;
        if (!viewport) return undefined;
        const check = () =>
            setIsOpen(
                viewport.scale === 1 &&
                    viewport.height < window.innerHeight * (1 - KEYBOARD_SHARE)
            );
        viewport.addEventListener('resize', check);
        return () => viewport.removeEventListener('resize', check);
    }, []);
    return isOpen;
};

const ACCOUNT_PAGES = /^\/(account|profile|backup|about)(\/|$)/;

// Navigation on phones: two tabs on each side of the button that adds things.
// Everything else is one tap away under Browse.
const PhoneBar: React.FC = () => {
    const { t } = useTranslation();
    const navigate = useNavigate();
    const { pathname } = useLocation();
    const { open: captureOpen } = useCaptureUi();
    const calendarEnabled = useStore(
        (state) => state.userSettingsStore.calendarEnabled
    );
    const keyboardOpen = useKeyboardOpen();
    const covered = useScreenCovered(!captureOpen, BAR);

    if (captureOpen || covered || keyboardOpen) return null;

    const second = calendarEnabled
        ? {
              path: '/calendar',
              label: t('sidebar.calendar', 'Calendar'),
              Icon: CalendarIcon,
          }
        : {
              path: '/upcoming',
              label: t('sidebar.upcoming', 'Upcoming'),
              Icon: ClockIcon,
          };
    const current = pathname.startsWith('/today')
        ? '/today'
        : pathname.startsWith(second.path)
          ? second.path
          : ACCOUNT_PAGES.test(pathname)
            ? '/account'
            : '/browse';

    const tab = (
        path: string,
        label: string,
        Icon: React.ComponentType<{ className?: string }>
    ) => {
        const active = current === path;
        return (
            <button
                type="button"
                data-testid={`phone-tab-${path.slice(1)}`}
                onClick={() => {
                    if (pathname === path) {
                        document
                            .querySelector('[data-page-scroll]')
                            ?.scrollTo({ top: 0, behavior: 'smooth' });
                    } else {
                        navigate(path, { state: { title: label } });
                    }
                }}
                className={`flex h-full flex-col items-center justify-center gap-0.5 rounded-item text-xs focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-500 ${
                    active
                        ? 'font-semibold text-blue-600 dark:text-blue-400'
                        : 'font-medium text-gray-600 dark:text-gray-300'
                }`}
            >
                <span
                    aria-current={active ? 'page' : undefined}
                    className="relative flex h-7 w-[52px] items-center justify-center"
                >
                    <Icon className="h-[22px] w-[22px]" />
                </span>
                {label}
            </button>
        );
    };

    return (
        <nav
            aria-label={t('navigation.main', 'Main')}
            data-testid="phone-bar"
            className="fixed animate-menu-in inset-x-[6px] bottom-[calc(6px+env(safe-area-inset-bottom))] z-[10030] grid h-16 grid-cols-5 rounded-nav border border-gray-200 bg-white shadow-lg phone:hidden dark:border-gray-700 dark:bg-gray-900"
        >
            <ActivePill />
            {tab('/today', t('sidebar.today', 'Today'), CalendarDaysIcon)}
            {tab(second.path, second.label, second.Icon)}
            <button
                type="button"
                data-testid="capture-phone-button"
                onClick={() => openCapture('inbox')}
                aria-label={t('capture.add', 'Add')}
                className="-mt-[14px] flex h-12 w-12 items-center justify-center justify-self-center rounded-full bg-blue-600 text-white shadow-md transition-colors duration-fast hover:bg-blue-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 focus-visible:ring-offset-2"
            >
                <PlusIcon className="h-6 w-6" />
            </button>
            {tab('/browse', t('navigation.browse', 'Browse'), Squares2X2Icon)}
            {tab(
                '/account',
                t('navigation.account', 'Account'),
                UserCircleIcon
            )}
        </nav>
    );
};

export default PhoneBar;
