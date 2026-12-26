import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router-dom';
import {
    ActivityCategory,
    ActivityEvent,
    fetchActivity,
} from '../../utils/adminService';
import ActivityList from './ActivityList';
import {
    AdminEmpty,
    AdminError,
    AdminPage,
    AdminSkeleton,
    BUTTON,
    CARD,
    SELECT,
} from './ui';

const CATEGORIES: ActivityCategory[] = [
    'admin',
    'sign_ins',
    'failed',
    'security',
];

// Who signed in, who failed to, and what admins changed.
const AdminActivityPage: React.FC = () => {
    const { t } = useTranslation();
    const [params, setParams] = useSearchParams();
    const show = params.get('show') as ActivityCategory | null;
    const category = show && CATEGORIES.includes(show) ? show : '';

    const [events, setEvents] = useState<ActivityEvent[] | null>(null);
    const [next, setNext] = useState<number | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [loadingMore, setLoadingMore] = useState(false);

    const load = useCallback(async () => {
        setEvents(null);
        setError(null);
        try {
            const page = await fetchActivity({ category });
            setEvents(page.events);
            setNext(page.next_before);
        } catch (err: any) {
            setError(err.message);
        }
    }, [category]);

    useEffect(() => {
        load();
    }, [load]);

    const loadMore = async () => {
        setLoadingMore(true);
        try {
            const page = await fetchActivity({ category, before: next });
            setEvents((prev) => [...(prev ?? []), ...page.events]);
            setNext(page.next_before);
        } catch (err: any) {
            setError(err.message);
        } finally {
            setLoadingMore(false);
        }
    };

    return (
        <AdminPage
            title={t('adminArea.activity.title', 'Activity')}
            description={t(
                'adminArea.activity.description',
                'Sign-ins, security changes and what admins did on this server.'
            )}
            testId="admin-activity-page"
            actions={
                <select
                    aria-label={t('adminArea.activity.filter', 'Show')}
                    value={category}
                    onChange={(e) =>
                        setParams(
                            e.target.value ? { show: e.target.value } : {},
                            { replace: true }
                        )
                    }
                    className={SELECT}
                    data-testid="activity-filter"
                >
                    <option value="">
                        {t('adminArea.activity.all', 'All Activity')}
                    </option>
                    <option value="admin">
                        {t('adminArea.activity.admin', 'Admin Changes')}
                    </option>
                    <option value="sign_ins">
                        {t('adminArea.activity.signIns', 'Sign-Ins')}
                    </option>
                    <option value="failed">
                        {t('adminArea.activity.failed', 'Failed Sign-Ins')}
                    </option>
                    <option value="security">
                        {t('adminArea.activity.security', 'Account Security')}
                    </option>
                </select>
            }
        >
            {error && <AdminError message={error} onRetry={load} />}
            {!events && !error && <AdminSkeleton rows={8} />}
            {events && (
                <div>
                    <div className={CARD}>
                        {events.length === 0 ? (
                            <AdminEmpty>
                                {t(
                                    'adminArea.activity.empty',
                                    'No activity matches this filter.'
                                )}
                            </AdminEmpty>
                        ) : (
                            <ActivityList events={events} />
                        )}
                    </div>
                    {next && (
                        <button
                            type="button"
                            className={`${BUTTON.secondary} mt-4`}
                            onClick={loadMore}
                            disabled={loadingMore}
                            data-testid="activity-more"
                        >
                            {t('adminArea.activity.more', 'Show Older')}
                        </button>
                    )}
                </div>
            )}
        </AdminPage>
    );
};

export default AdminActivityPage;
