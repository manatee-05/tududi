import React, { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
    ArrowLeftIcon,
    ArrowRightOnRectangleIcon,
    Bars3Icon,
    ChartBarIcon,
    ChatBubbleLeftIcon,
    ClipboardDocumentListIcon,
    CreditCardIcon,
    EnvelopeIcon,
    HomeIcon,
    KeyIcon,
    NewspaperIcon,
    QueueListIcon,
    ServerStackIcon,
    SparklesIcon,
    IdentificationIcon,
    UserGroupIcon,
    UsersIcon,
    XMarkIcon,
} from '@heroicons/react/24/outline';
import { getAssetPath } from '../../config/paths';
import SignOutDialog from '../Shared/SignOutDialog';
import { User } from '../../entities/User';
import { useHostedMode } from '../../hooks/useHostedMode';
import UpgradeModal from '../Billing/UpgradeModal';
import { personName } from './format';

type Icon = React.ComponentType<{ className?: string }>;

interface NavItem {
    to: string;
    label: string;
    Icon: Icon;
    end?: boolean;
}

interface NavGroup {
    label: string | null;
    items: NavItem[];
}

const FOCUS =
    'focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400';

// The admin area has a frame of its own: a dark sidebar in light and dark
// mode, with the admin pages and nothing from the app but the way back.
const AdminLayout: React.FC<{
    currentUser: User;
    onSignOut: () => void;
}> = ({ currentUser, onSignOut }) => {
    const { t } = useTranslation();
    const hosted = useHostedMode();
    const location = useLocation();
    const [menuOpen, setMenuOpen] = useState(false);
    const [askSignOut, setAskSignOut] = useState(false);
    // An admin of a customer account on a hosted instance manages people only.
    const runsServer = currentUser.is_admin === true;

    useEffect(() => {
        setMenuOpen(false);
    }, [location.pathname]);

    useEffect(() => {
        if (!menuOpen) return;
        const onKey = (e: KeyboardEvent) => {
            if (e.key === 'Escape') setMenuOpen(false);
        };
        document.addEventListener('keydown', onKey);
        return () => document.removeEventListener('keydown', onKey);
    }, [menuOpen]);

    const people: NavGroup = {
        label: t('adminArea.nav.people', 'People'),
        items: [
            {
                to: '/admin/users',
                label: t('adminArea.nav.users', 'Users'),
                Icon: UsersIcon,
            },
            {
                to: '/admin/groups',
                label: t('adminArea.nav.groups', 'Groups'),
                Icon: UserGroupIcon,
            },
            {
                to: '/admin/roles',
                label: t('adminArea.nav.roles', 'Roles'),
                Icon: IdentificationIcon,
            },
        ],
    };

    const groups: NavGroup[] = !runsServer
        ? [people]
        : [
              {
                  label: null,
                  items: [
                      {
                          to: '/admin',
                          label: t('adminArea.nav.overview', 'Overview'),
                          Icon: HomeIcon,
                          end: true,
                      },
                  ],
              },
              people,
              {
                  label: t('adminArea.nav.security', 'Security'),
                  items: [
                      {
                          to: '/admin/sign-in',
                          label: t('adminArea.nav.signIn', 'Sign-In'),
                          Icon: KeyIcon,
                      },
                      {
                          to: '/admin/activity',
                          label: t('adminArea.nav.activity', 'Activity'),
                          Icon: ClipboardDocumentListIcon,
                      },
                  ],
              },
              {
                  label: t('adminArea.nav.server', 'Server'),
                  items: [
                      {
                          to: '/admin/system',
                          label: t('adminArea.nav.system', 'System'),
                          Icon: ServerStackIcon,
                      },
                      {
                          to: '/admin/email',
                          label: t('adminArea.nav.email', 'Email'),
                          Icon: EnvelopeIcon,
                      },
                  ],
              },
              {
                  label: t('adminArea.nav.content', 'Content'),
                  items: [
                      {
                          to: '/admin/feedback',
                          label: t('adminArea.nav.feedback', 'Feedback'),
                          Icon: ChatBubbleLeftIcon,
                      },
                      {
                          to: '/admin/blog',
                          label: t('adminArea.nav.blog', 'Blog'),
                          Icon: NewspaperIcon,
                      },
                  ],
              },
              ...(hosted
                  ? [
                        {
                            label: t('adminArea.nav.hosting', 'Hosting'),
                            items: [
                                {
                                    to: '/admin/usage',
                                    label: t('adminArea.nav.usage', 'Usage'),
                                    Icon: ChartBarIcon,
                                },
                                {
                                    to: '/admin/billing',
                                    label: t(
                                        'adminArea.nav.billing',
                                        'Billing'
                                    ),
                                    Icon: CreditCardIcon,
                                },
                                {
                                    to: '/admin/ai-usage',
                                    label: t(
                                        'adminArea.nav.aiUsage',
                                        'AI Usage'
                                    ),
                                    Icon: SparklesIcon,
                                },
                                {
                                    to: '/admin/waitlist',
                                    label: t(
                                        'adminArea.nav.waitlist',
                                        'Waitlist'
                                    ),
                                    Icon: QueueListIcon,
                                },
                            ],
                        },
                    ]
                  : []),
          ];

    const backToApp = (
        <Link
            to="/today"
            className={`flex items-center gap-2 rounded-lg border border-gray-700 px-3 py-2 text-sm font-medium text-gray-100 hover:bg-gray-800 ${FOCUS}`}
            data-testid="admin-back-to-app"
        >
            <ArrowLeftIcon className="h-4 w-4 shrink-0" />
            {t('adminArea.backToApp', 'Back to Tasks')}
        </Link>
    );

    return (
        <div
            className="flex h-screen flex-col bg-gray-50 text-gray-900 dark:bg-gray-950 dark:text-gray-100 lg:flex-row"
            data-testid="admin-shell"
        >
            <UpgradeModal />

            <header className="flex shrink-0 items-center gap-3 bg-gray-900 px-3 pb-2 pt-[calc(0.5rem+env(safe-area-inset-top))] text-gray-100 lg:hidden">
                <button
                    type="button"
                    onClick={() => setMenuOpen(true)}
                    aria-label={t('adminArea.openMenu', 'Open Menu')}
                    aria-expanded={menuOpen}
                    className={`rounded-lg p-2.5 hover:bg-gray-800 ${FOCUS}`}
                    data-testid="admin-menu-button"
                >
                    <Bars3Icon className="h-6 w-6" />
                </button>
                <span className="flex-1 truncate text-base font-semibold">
                    {t('adminArea.title', 'Administration')}
                </span>
                <Link
                    to="/today"
                    className={`rounded-lg px-3 py-2.5 text-sm font-medium text-gray-100 hover:bg-gray-800 ${FOCUS}`}
                >
                    {t('adminArea.backToApp', 'Back to Tasks')}
                </Link>
            </header>

            {menuOpen && (
                <div
                    className="fixed inset-0 z-40 bg-black/60 lg:hidden"
                    onClick={() => setMenuOpen(false)}
                    aria-hidden="true"
                />
            )}

            <aside
                className={`${
                    menuOpen ? 'flex' : 'hidden lg:flex'
                } fixed inset-y-0 left-0 z-50 w-72 max-w-[85vw] flex-col bg-gray-900 pt-[env(safe-area-inset-top)] text-gray-100 lg:static lg:z-auto lg:my-1.5 lg:ml-1.5 lg:w-60 lg:shrink-0 lg:rounded-xl lg:pt-0 lg:dark:border lg:dark:border-gray-800`}
            >
                <div className="space-y-4 p-3">
                    <div className="flex items-center gap-2 px-1 pt-1">
                        <img
                            src={getAssetPath('brand/tasks-lockup-on-dark.svg')}
                            alt="Tasks"
                            className="h-4 w-auto"
                        />
                        <span
                            className="h-4 w-px bg-gray-700"
                            aria-hidden="true"
                        />
                        <span className="min-w-0 flex-1 truncate text-sm font-medium text-gray-300">
                            {t('adminArea.title', 'Administration')}
                        </span>
                        {menuOpen && (
                            <button
                                type="button"
                                onClick={() => setMenuOpen(false)}
                                aria-label={t(
                                    'adminArea.closeMenu',
                                    'Close Menu'
                                )}
                                className={`rounded-lg p-2 hover:bg-gray-800 lg:hidden ${FOCUS}`}
                            >
                                <XMarkIcon className="h-5 w-5" />
                            </button>
                        )}
                    </div>
                    {backToApp}
                </div>

                <nav
                    aria-label={t('adminArea.title', 'Administration')}
                    className="flex-1 space-y-4 overflow-y-auto px-3 pb-3"
                >
                    {groups.map((group, index) => (
                        <div key={group.label ?? index}>
                            {group.label && (
                                <div className="px-2 pb-1 text-xs font-medium text-gray-300">
                                    {group.label}
                                </div>
                            )}
                            <ul className="space-y-0.5">
                                {group.items.map(({ to, label, Icon, end }) => (
                                    <li key={to}>
                                        <NavLink
                                            to={to}
                                            end={end}
                                            className={({ isActive }) =>
                                                `flex h-11 items-center gap-2.5 rounded-lg px-2 text-sm lg:h-8 ${FOCUS} ${
                                                    isActive
                                                        ? 'bg-gray-700 font-medium text-white'
                                                        : 'text-gray-300 hover:bg-gray-800 hover:text-white'
                                                }`
                                            }
                                        >
                                            <Icon className="h-4 w-4 shrink-0" />
                                            {label}
                                        </NavLink>
                                    </li>
                                ))}
                            </ul>
                        </div>
                    ))}
                </nav>

                <div className="flex items-center gap-2 border-t border-gray-800 p-3">
                    <div className="min-w-0 flex-1 px-1">
                        <div className="truncate text-sm text-gray-100">
                            {personName(currentUser)}
                        </div>
                        {currentUser.name && currentUser.email && (
                            <div className="truncate text-xs text-gray-300">
                                {currentUser.email}
                            </div>
                        )}
                    </div>
                    <button
                        type="button"
                        onClick={() => setAskSignOut(true)}
                        aria-label={t('adminArea.signOut', 'Sign Out')}
                        title={t('adminArea.signOut', 'Sign Out')}
                        className={`rounded-lg p-2 text-gray-300 hover:bg-gray-800 hover:text-white ${FOCUS}`}
                        data-testid="admin-sign-out"
                    >
                        <ArrowRightOnRectangleIcon className="h-5 w-5" />
                    </button>
                </div>
            </aside>

            <main className="min-h-0 min-w-0 flex-1 overflow-y-auto">
                <React.Suspense fallback={null}>
                    <Outlet />
                </React.Suspense>
            </main>
            {askSignOut && (
                <SignOutDialog
                    onConfirm={() => {
                        setAskSignOut(false);
                        onSignOut();
                    }}
                    onCancel={() => setAskSignOut(false)}
                />
            )}
        </div>
    );
};

export default AdminLayout;
