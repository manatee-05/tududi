import React from 'react';
import Notice, { NOTICE_ACTION } from '../Shared/Notice';
import { formatDate } from '../../utils/dateUtils';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useBillingStatus } from '../../hooks/useTrialStatus';

const DAY_MS = 24 * 60 * 60 * 1000;

// Days left, counting a started day as a whole one, so the last day of a
// trial reads "1 day left" rather than "0".
export const daysLeft = (until: string, now = Date.now()): number =>
    Math.max(1, Math.ceil((new Date(until).getTime() - now) / DAY_MS));

// After an unpaid trial ends: a bar at the top of every page saying the data
// is read-only and when the account will be deleted, with a way to
// subscribe. The trial itself is counted down in the sidebar
// (SidebarTrialCard). Renders nothing anywhere else.
const TrialBanner: React.FC = () => {
    const { t } = useTranslation();
    const status = useBillingStatus();

    if (!status?.read_only || !status.read_only_until) return null;

    return (
        <Notice
            severity="warning"
            data-testid="trial-read-only-banner"
            action={
                <Link
                    to="/subscription/new"
                    className={NOTICE_ACTION}
                    data-testid="trial-banner-subscribe"
                >
                    {t('subscription.subscribe', 'Subscribe')}
                </Link>
            }
        >
            {t('subscription.readOnlyBanner', {
                defaultValue:
                    'Your trial has ended, so your data is read-only. Subscribe to keep using Tasks, or export your data. The account will be deleted on {{date}}.',
                date: formatDate(new Date(status.read_only_until), 'medium'),
            })}
        </Notice>
    );
};

export default TrialBanner;
