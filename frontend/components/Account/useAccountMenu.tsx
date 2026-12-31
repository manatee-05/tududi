import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
    ArrowRightStartOnRectangleIcon,
    BugAntIcon,
    CircleStackIcon,
    Cog6ToothIcon,
    InformationCircleIcon,
    MoonIcon,
    ShieldCheckIcon,
    Squares2X2Icon,
    SunIcon,
} from '@heroicons/react/24/outline';
import { getApiPath } from '../../config/paths';
import { canOpenAccess } from '../../entities/Role';
import { FeatureFlags, getFeatureFlags } from '../../utils/featureFlags';
import { signOut } from '../../utils/signOut';
import PlanBadge from '../Billing/PlanBadge';
import FeedbackModal from '../Feedback/FeedbackModal';
import SignOutDialog from '../Shared/SignOutDialog';
import AppLauncherModal from '../Sidebar/AppLauncherModal';

export interface AccountUser {
    email: string;
    name?: string;
    surname?: string;
    is_admin?: boolean;
    role?: string;
    avatar_image?: string;
}

export interface AccountProps {
    currentUser: AccountUser;
    setCurrentUser: (user: null) => void;
    isDarkMode: boolean;
    toggleDarkMode: () => void;
}

const ITEM =
    'flex w-full items-center gap-[11px] rounded-item px-[11px] min-h-[36px] max-phone:min-h-[48px] text-left text-sm max-phone:text-[16px] text-gray-700 hover:bg-gray-100 dark:text-gray-200 dark:hover:bg-gray-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-500';
const ICON = 'h-[18px] w-[18px] shrink-0 text-gray-500 dark:text-gray-400';

// The account links, and the dialogs they open. Shared by the menu beside the
// sidebar and the Account page on phones. The dialogs are kept apart so they
// stay open after the menu closes.
export const useAccountMenu = (
    { currentUser, setCurrentUser, isDarkMode, toggleDarkMode }: AccountProps,
    onDone: () => void = () => undefined
) => {
    const { t } = useTranslation();
    const navigate = useNavigate();
    const [dialog, setDialog] = useState<
        'signOut' | 'feedback' | 'pages' | null
    >(null);
    const [version, setVersion] = useState('');
    const [flags, setFlags] = useState<FeatureFlags | null>(null);

    useEffect(() => {
        getFeatureFlags()
            .then(setFlags)
            .catch(() => undefined);
    }, []);

    // The version is not shown to people (admins find it under System); it
    // goes along with feedback.
    useEffect(() => {
        if (dialog !== 'feedback') return;
        fetch(getApiPath('version'))
            .then((response) => response.json())
            .then((data) => setVersion(data.version ?? ''))
            .catch(() => undefined);
    }, [dialog]);

    const go = (path: string, title?: string) => {
        navigate(path, title ? { state: { title } } : undefined);
        onDone();
    };
    const open = (next: typeof dialog) => {
        setDialog(next);
        onDone();
    };
    const close = () => setDialog(null);

    const items = [
        {
            id: 'settings',
            label: t('navigation.profileSettings', 'Profile Settings'),
            Icon: Cog6ToothIcon,
            run: () => go('/profile'),
        },
        {
            id: 'backup',
            label: t('navigation.backupRestore', 'Backup & Restore'),
            Icon: CircleStackIcon,
            run: () => go('/backup'),
        },
        canOpenAccess(currentUser) && {
            id: 'admin',
            label: t('adminArea.title', 'Administration'),
            Icon: ShieldCheckIcon,
            run: () => go('/admin'),
        },
        {
            id: 'pages',
            label: t('sidebar.allEntities', 'All Pages'),
            Icon: Squares2X2Icon,
            run: () => open('pages'),
        },
        {
            id: 'dark-mode',
            label: isDarkMode
                ? t('navigation.lightMode', 'Light Mode')
                : t('navigation.darkMode', 'Dark Mode'),
            Icon: isDarkMode ? SunIcon : MoonIcon,
            run: toggleDarkMode,
        },
        {
            id: 'feedback',
            label: t('feedback.title', 'Send Feedback'),
            Icon: BugAntIcon,
            run: () => open('feedback'),
        },
        !flags?.hosted && {
            id: 'about',
            label: t('navigation.about', 'About'),
            Icon: InformationCircleIcon,
            run: () => go('/about'),
        },
    ].filter((item): item is Exclude<typeof item, false> => !!item);

    const links = (
        <div>
            {flags?.hosted && <PlanBadge />}
            {items.map(({ id, label, Icon, run }) => (
                <button
                    key={id}
                    type="button"
                    onClick={run}
                    className={ITEM}
                    data-testid={`account-${id}`}
                >
                    <Icon className={ICON} />
                    {label}
                </button>
            ))}
            <hr className="my-1.5 border-gray-200 dark:border-gray-700" />
            <button
                type="button"
                onClick={() => open('signOut')}
                className={ITEM}
                data-testid="account-sign-out"
            >
                <ArrowRightStartOnRectangleIcon className={ICON} />
                {t('auth.signOut', 'Sign Out')}
            </button>
        </div>
    );

    const confirmSignOut = async () => {
        close();
        if (await signOut()) {
            setCurrentUser(null);
            navigate('/login');
        }
    };

    const dialogs = (
        <>
            {dialog === 'signOut' && (
                <SignOutDialog
                    onConfirm={() => void confirmSignOut()}
                    onCancel={close}
                />
            )}
            {dialog === 'feedback' && (
                <FeedbackModal
                    onClose={close}
                    appVersion={version || undefined}
                />
            )}
            <AppLauncherModal
                isOpen={dialog === 'pages'}
                isAdmin={canOpenAccess(currentUser)}
                onClose={close}
                onSelect={(path, title) => {
                    close();
                    go(path, title);
                }}
            />
        </>
    );

    return { links, dialogs };
};

export const accountName = (user: AccountUser) =>
    [user.name, user.surname].filter(Boolean).join(' ') || user.email;
