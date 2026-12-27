import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import {
    ChevronDoubleLeftIcon,
    ChevronDoubleRightIcon,
} from '@heroicons/react/24/outline';
import TelegramIcon from '../Shared/Icons/TelegramIcon';
import AccountAvatar from '../Account/AccountAvatar';
import {
    AccountProps,
    accountName,
    useAccountMenu,
} from '../Account/useAccountMenu';
import { useTelegramStatus } from '../../contexts/TelegramStatusContext';
import { ICON_CLASS, ROW_CLASS, ROW_IDLE } from './SidebarSection';

interface SidebarFooterProps extends AccountProps {
    // Labels hidden: the rail
    compact: boolean;
    // What the button at the bottom does
    isPinnedOpen: boolean;
    onToggle: () => void;
    // Keeps a peeking sidebar open while the menu is
    onMenuOpenChange?: (open: boolean) => void;
}

const MENU_GAP_PX = 12;

// The bottom of the sidebar: the account, and below it the button that
// collapses or opens the sidebar.
const SidebarFooter: React.FC<SidebarFooterProps> = ({
    compact,
    isPinnedOpen,
    onToggle,
    onMenuOpenChange,
    ...account
}) => {
    const { t } = useTranslation();
    const { status: telegramStatus } = useTelegramStatus();
    const [menuLeft, setMenuLeft] = useState<number | null>(null);
    const buttonRef = useRef<HTMLButtonElement>(null);
    const menuRef = useRef<HTMLDivElement>(null);
    const isMenuOpen = menuLeft !== null;

    const closeMenu = () => setMenuLeft(null);
    const { links, dialogs } = useAccountMenu(account, closeMenu);

    useEffect(() => {
        onMenuOpenChange?.(isMenuOpen);
        if (!isMenuOpen) return undefined;
        menuRef.current?.querySelector('button')?.focus();
        const onPointerDown = (event: PointerEvent) => {
            const target = event.target as Node;
            if (
                !menuRef.current?.contains(target) &&
                !buttonRef.current?.contains(target)
            ) {
                closeMenu();
            }
        };
        const onKeyDown = (event: KeyboardEvent) => {
            if (event.key !== 'Escape') return;
            closeMenu();
            buttonRef.current?.focus();
        };
        document.addEventListener('pointerdown', onPointerDown);
        document.addEventListener('keydown', onKeyDown);
        return () => {
            document.removeEventListener('pointerdown', onPointerDown);
            document.removeEventListener('keydown', onKeyDown);
        };
    }, [isMenuOpen]);

    const toggleMenu = () => {
        if (isMenuOpen) {
            closeMenu();
            return;
        }
        const sidebar = buttonRef.current?.closest('nav');
        setMenuLeft(
            (sidebar?.getBoundingClientRect().right ?? 0) + MENU_GAP_PX
        );
    };

    const name = accountName(account.currentUser);
    const toggleLabel = isPinnedOpen
        ? t('sidebar.collapse', 'Collapse Sidebar')
        : t('sidebar.keepOpen', 'Keep Sidebar Open');
    const ToggleIcon = isPinnedOpen
        ? ChevronDoubleLeftIcon
        : ChevronDoubleRightIcon;
    const telegramLabel =
        telegramStatus === 'healthy'
            ? t('sidebar.telegramConnected', 'Telegram connected')
            : t('sidebar.telegramProblem', 'Telegram connection problem');

    return (
        <div className="flex-shrink-0 pt-2">
            <button
                ref={buttonRef}
                type="button"
                onClick={toggleMenu}
                aria-haspopup="menu"
                aria-expanded={isMenuOpen}
                aria-label={t('navigation.accountOf', 'Account: {{name}}', {
                    name,
                })}
                title={compact ? name : undefined}
                data-testid="account-button"
                className={`${ROW_CLASS} ${ROW_IDLE} h-11 w-full gap-2.5 px-[5px] ${isMenuOpen ? 'bg-blue-50 dark:bg-gray-700' : ''}`}
            >
                <AccountAvatar user={account.currentUser} />
                {!compact && (
                    <span className="min-w-0 flex-1 text-left leading-tight">
                        <span className="block truncate font-medium">
                            {name}
                        </span>
                        {name !== account.currentUser.email && (
                            <span className="block truncate text-xs text-gray-500 dark:text-gray-400">
                                {account.currentUser.email}
                            </span>
                        )}
                    </span>
                )}
                {!compact && telegramStatus !== 'none' && (
                    <span title={telegramLabel} className="pr-1.5">
                        <TelegramIcon
                            className={`h-4 w-4 ${telegramStatus === 'healthy' ? 'text-green-500' : 'text-red-500'}`}
                        />
                    </span>
                )}
            </button>
            <button
                type="button"
                onClick={onToggle}
                aria-expanded={isPinnedOpen}
                aria-label={toggleLabel}
                title={compact ? toggleLabel : undefined}
                data-testid={
                    isPinnedOpen ? 'sidebar-collapse' : 'sidebar-rail-expand'
                }
                className={`${ROW_CLASS} ${ROW_IDLE} w-full gap-[11px] px-[10px]`}
            >
                <ToggleIcon
                    className={`${ICON_CLASS} text-gray-500 dark:text-gray-400`}
                />
                {!compact && <span className="truncate">{toggleLabel}</span>}
            </button>
            {isMenuOpen &&
                createPortal(
                    <div
                        className={account.isDarkMode ? 'dark' : ''}
                        data-testid="account-menu"
                    >
                        <div
                            ref={menuRef}
                            role="dialog"
                            aria-label={t('navigation.account', 'Account')}
                            style={{ left: menuLeft }}
                            className="fixed bottom-[6px] z-[10050] w-60 animate-dialog-in rounded-nav border border-gray-200 bg-white p-1.5 shadow-lg dark:border-gray-700 dark:bg-gray-900"
                        >
                            {links}
                        </div>
                    </div>,
                    document.body
                )}
            {dialogs}
        </div>
    );
};

export default SidebarFooter;
