import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { getApiPath } from '../../config/paths';
import { handleAuthResponse } from '../../utils/authUtils';
import AdminUserStatusTable from './AdminUserStatusTable';
import AdminTrends, { Delta, Trends, percentOf } from './AdminTrends';
import AdminFunnel, { Funnel } from './AdminFunnel';
import AdminInsights, { Insight } from './AdminInsights';

interface Overview {
    users: {
        total: number;
        admins: number;
        verified: number;
        last24h: number;
        empty: number;
    };
    content: { tasks: number; projects: number; notes: number };
    waitlist: { total: number; last7d: number };
    feedback: { open: number };
    trends?: Trends;
    funnel?: Funnel;
    insights?: Insight[];
    billing: {
        paying: number;
        hosted: boolean;
        subscription_required: boolean;
        provider: string | null;
    };
    instance: {
        registration_enabled: boolean;
        version: string;
        environment: string;
    };
}

const Stat: React.FC<{
    label: string;
    value: React.ReactNode;
    hint?: React.ReactNode;
    testId?: string;
}> = ({ label, value, hint, testId }) => (
    <div className="px-4 py-3" data-testid={testId}>
        <p className="text-xs text-gray-500 dark:text-gray-400">{label}</p>
        <p className="text-2xl font-semibold text-gray-900 dark:text-gray-100 tabular-nums">
            {value}
        </p>
        {hint && (
            <p className="text-xs text-gray-500 dark:text-gray-400">{hint}</p>
        )}
    </div>
);

// Signups, activity and billing figures for whoever runs a hosted instance.
const AdminDashboardPage: React.FC = () => {
    const { t } = useTranslation();
    const [data, setData] = useState<Overview | null>(null);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        const load = async () => {
            try {
                const res = await fetch(getApiPath('admin/overview'), {
                    credentials: 'include',
                });
                await handleAuthResponse(res, 'Failed to load the overview.');
                setData(await res.json());
            } catch (err: any) {
                setError(
                    err.message ||
                        t(
                            'errors.loadDashboard',
                            "Couldn't load the dashboard. Try again."
                        )
                );
            }
        };
        load();
    }, []);

    if (error) {
        return (
            <div className="w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
                <p className="text-red-500" data-testid="admin-dashboard-error">
                    {error}
                </p>
            </div>
        );
    }

    if (!data) {
        return (
            <div className="w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 text-gray-500 dark:text-gray-400">
                {t('common.loading', 'Loading…')}
            </div>
        );
    }

    const { trends, funnel } = data;
    const visits = trends?.visits;
    const visitors = visits
        ? {
              now: visits.landing.visitors.last7d + visits.blog.visitors.last7d,
              before:
                  visits.landing.visitors.prev7d + visits.blog.visitors.prev7d,
          }
        : null;
    // People who opened the app this week when visits are tracked, else
    // people who created something.
    const weekly = visits?.app_users
        ? { now: visits.app_users.wau, before: visits.app_users.prev_wau }
        : trends
          ? { now: trends.active_users_7d, before: null }
          : null;

    return (
        <div className="w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
            <h1 className="text-2xl font-semibold text-gray-900 dark:text-gray-100 mb-1">
                {t('adminArea.nav.usage', 'Usage')}
            </h1>
            <p className="text-sm text-gray-500 dark:text-gray-400 mb-6">
                {t(
                    'admin.dashboard.subtitleTotals',
                    '{{users}} users · {{tasks}} tasks · {{waitlist}} on the waitlist · version {{version}} · {{env}}',
                    {
                        users: data.users.total,
                        tasks: data.content.tasks,
                        waitlist: data.waitlist.total,
                        version: data.instance.version,
                        env: data.instance.environment,
                    }
                )}
            </p>

            <div className="grid grid-cols-2 lg:grid-cols-5 bg-white dark:bg-gray-900 rounded-lg py-2 mb-6">
                {visitors && (
                    <Stat
                        label={t(
                            'admin.dashboard.visitors',
                            'Visitors, 7 days'
                        )}
                        value={visitors.now}
                        hint={
                            <Delta
                                now={visitors.now}
                                before={visitors.before}
                            />
                        }
                        testId="admin-stat-visitors"
                    />
                )}
                {trends && (
                    <Stat
                        label={t('admin.dashboard.signups', 'Signups, 7 days')}
                        value={trends.signups.last7d}
                        hint={
                            <Delta
                                now={trends.signups.last7d}
                                before={trends.signups.prev7d}
                            />
                        }
                        testId="admin-stat-signups"
                    />
                )}
                {funnel && (
                    <Stat
                        label={t(
                            'admin.dashboard.activation',
                            'Activation, {{days}} days',
                            { days: funnel.days }
                        )}
                        value={percentOf(
                            funnel.current.activated,
                            funnel.current.signups
                        )}
                        hint={t(
                            'admin.dashboard.activationHint',
                            '{{n}} of {{total}} signups',
                            {
                                n: funnel.current.activated,
                                total: funnel.current.signups,
                            }
                        )}
                        testId="admin-stat-activation"
                    />
                )}
                {weekly && (
                    <Stat
                        label={t('admin.dashboard.weeklyUsers', 'Weekly users')}
                        value={weekly.now}
                        hint={
                            weekly.before !== null ? (
                                <Delta
                                    now={weekly.now}
                                    before={weekly.before}
                                />
                            ) : (
                                t(
                                    'admin.dashboard.weeklyUsersHint',
                                    'created something'
                                )
                            )
                        }
                        testId="admin-stat-weekly"
                    />
                )}
                {data.billing.hosted ? (
                    <Stat
                        label={t('admin.dashboard.paying', 'Paying')}
                        value={data.billing.paying}
                        hint={[
                            percentOf(data.billing.paying, data.users.total),
                            data.billing.provider,
                            data.billing.subscription_required
                                ? t('admin.dashboard.gated', 'gated')
                                : null,
                        ]
                            .filter(Boolean)
                            .join(' · ')}
                        testId="admin-stat-paying"
                    />
                ) : (
                    <Stat
                        label={t('admin.dashboard.users', 'Users')}
                        value={data.users.total}
                        hint={t(
                            'admin.dashboard.selfHostedUsers',
                            'self-hosted · {{n}} new today',
                            { n: data.users.last24h }
                        )}
                        testId="admin-stat-users"
                    />
                )}
            </div>

            {data.insights && <AdminInsights insights={data.insights} />}
            {funnel && <AdminFunnel funnel={funnel} />}
            {trends && <AdminTrends trends={trends} />}

            <AdminUserStatusTable />
        </div>
    );
};

export default AdminDashboardPage;
