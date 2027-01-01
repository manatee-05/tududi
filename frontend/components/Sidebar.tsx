import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { getAssetPath } from '../config/paths';
import SidebarTrialCard from './Billing/SidebarTrialCard';
import ActivePill from './Sidebar/ActivePill';
import SidebarCreateMenu, {
    useCreateActions,
} from './Sidebar/SidebarCreateMenu';
import SidebarFooter from './Sidebar/SidebarFooter';
import SidebarGroups, {
    type SidebarGroupsProps,
} from './Sidebar/SidebarGroups';
import SidebarRail from './Sidebar/SidebarRail';
import SidebarResizeHandle from './Sidebar/SidebarResizeHandle';
import type { AccountProps } from './Account/useAccountMenu';
import { KeyboardShortcutsConfig } from '../utils/keyboardShortcutsService';
import { useStore } from '../store/useStore';
import { sidebarPercentToPx } from '../utils/sidebarWidth';

const PEEK_OPEN_MS = 140;
const PEEK_CLOSE_MS = 220;

interface SidebarProps
    extends
        Omit<SidebarGroupsProps, 'handleNavClick' | 'location' | 'cards'>,
        AccountProps {
    // Open because of the page or the person's own choice
    isOpen: boolean;
    setOpen: (open: boolean) => void;
    // Open for as long as the pointer or the keyboard is in the rail
    isPeeking: boolean;
    setPeeking: (peeking: boolean) => void;
    keyboardShortcuts?: KeyboardShortcutsConfig | null;
    currentUser: AccountProps['currentUser'];
}

// The floating sidebar on tablets and computers. Phones have PhoneBar.
const Sidebar: React.FC<SidebarProps> = ({
    isOpen,
    setOpen,
    isPeeking,
    setPeeking,
    currentUser,
    setCurrentUser,
    isDarkMode,
    toggleDarkMode,
    keyboardShortcuts,
    ...groups
}) => {
    const { t } = useTranslation();
    const navigate = useNavigate();
    const location = useLocation();
    const widthPercent = useStore(
        (state) => state.userSettingsStore.sidebarWidthPercent
    );
    const [isMenuOpen, setIsMenuOpen] = useState(false);
    const peekTimer = useRef<ReturnType<typeof setTimeout>>();
    const create = useCreateActions({ ...groups, keyboardShortcuts });

    useEffect(() => {
        document.documentElement.style.setProperty(
            '--sidebar-width',
            `${sidebarPercentToPx(widthPercent)}px`
        );
    }, [widthPercent]);

    useEffect(() => () => clearTimeout(peekTimer.current), []);

    const schedulePeek = (peeking: boolean) => {
        clearTimeout(peekTimer.current);
        if (peeking === isPeeking || (peeking && isOpen)) return;
        peekTimer.current = setTimeout(
            () => setPeeking(peeking),
            peeking ? PEEK_OPEN_MS : PEEK_CLOSE_MS
        );
    };

    const handleNavClick = (path: string, title: string) =>
        navigate(path, { state: { title } });

    const expanded = isOpen || isPeeking || isMenuOpen;

    return (
        <nav
            aria-label={t('navigation.main', 'Main')}
            data-testid="sidebar"
            data-state={expanded ? 'open' : 'rail'}
            onPointerEnter={(event) => {
                if (event.pointerType === 'mouse') schedulePeek(true);
            }}
            onPointerLeave={(event) => {
                if (event.pointerType === 'mouse') schedulePeek(false);
            }}
            onFocus={(event) => {
                if (event.target.matches(':focus-visible')) schedulePeek(true);
            }}
            onBlur={(event) => {
                if (!event.currentTarget.contains(event.relatedTarget)) {
                    schedulePeek(false);
                }
            }}
            className={`fixed bottom-[6px] left-[6px] top-[6px] z-40 hidden transition-[width] duration-emphasized ease-standard phone:flex ${
                expanded ? 'w-sidebar' : 'w-rail'
            }`}
        >
            {/* Outside the clipped panel, so it can reach past its edge. */}
            {expanded && <SidebarResizeHandle />}
            <div className="flex min-w-0 flex-1 flex-col overflow-hidden rounded-nav border border-gray-200 bg-white p-2 text-gray-900 shadow-sm dark:border-gray-700 dark:bg-gray-900 dark:text-white">
                <div className="mb-1.5 flex h-10 flex-shrink-0 items-center justify-between pl-[9px]">
                    <Link
                        to="/"
                        className="hit-area-y flex items-center rounded-item no-underline focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                        aria-label="Tasks"
                    >
                        <img
                            src={getAssetPath(
                                expanded
                                    ? isDarkMode
                                        ? 'wide-logo-light.png'
                                        : 'wide-logo-dark.png'
                                    : 'icon-logo.png'
                            )}
                            alt=""
                            className={
                                expanded
                                    ? 'h-6 w-auto max-w-none'
                                    : '-ml-0.5 h-6 w-6 max-w-none rounded-md'
                            }
                        />
                    </Link>
                    {expanded && <SidebarCreateMenu {...create} />}
                </div>
                <div className="relative min-h-0 flex-1 overflow-y-auto overflow-x-hidden pb-2">
                    <div className="relative">
                        <ActivePill />
                        {expanded ? (
                            <SidebarGroups
                                {...groups}
                                currentUser={currentUser}
                                isDarkMode={isDarkMode}
                                handleNavClick={handleNavClick}
                                location={location}
                            />
                        ) : (
                            <SidebarRail
                                handleNavClick={handleNavClick}
                                location={location}
                                isDarkMode={isDarkMode}
                                openTaskModal={groups.openTaskModal}
                            />
                        )}
                    </div>
                </div>
                {expanded && <SidebarTrialCard />}
                <SidebarFooter
                    currentUser={currentUser}
                    setCurrentUser={setCurrentUser}
                    isDarkMode={isDarkMode}
                    toggleDarkMode={toggleDarkMode}
                    compact={!expanded}
                    isPinnedOpen={isOpen}
                    onToggle={() => {
                        clearTimeout(peekTimer.current);
                        setPeeking(false);
                        setOpen(!isOpen);
                    }}
                    onMenuOpenChange={setIsMenuOpen}
                />
            </div>
        </nav>
    );
};

export default Sidebar;
