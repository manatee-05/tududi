import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router-dom';
import { CalendarDaysIcon } from '@heroicons/react/24/outline';
import { useToast } from '../../Shared/ToastContext';
import CalendarFeedsManager from '../../CalendarFeeds/CalendarFeedsManager';
import GoogleCalendars from '../../CalendarFeeds/GoogleCalendars';
import {
    GoogleOverview,
    NO_GOOGLE,
    fetchGoogleOverview,
} from '../../../utils/googleCalendarService';
import {
    CalendarFeed,
    fetchCalendarFeeds,
} from '../../../utils/calendarFeedsService';

interface CalendarFeedsTabProps {
    isActive: boolean;
}

const CalendarFeedsTab: React.FC<CalendarFeedsTabProps> = ({ isActive }) => {
    const { t } = useTranslation();
    const { showErrorToast, showSuccessToast } = useToast();
    const [searchParams, setSearchParams] = useSearchParams();
    const [google, setGoogle] = useState<GoogleOverview>(NO_GOOGLE);
    const [feeds, setFeeds] = useState<CalendarFeed[]>([]);
    const [loading, setLoading] = useState(false);

    useEffect(() => {
        if (!isActive) return;
        setLoading(true);
        // The read-only links below still work when this cannot load.
        fetchGoogleOverview()
            .then(setGoogle)
            .catch(() => undefined);
        fetchCalendarFeeds()
            .then(setFeeds)
            .catch(() =>
                showErrorToast(
                    t(
                        'profile.calendars.loadError',
                        "Couldn't load calendars. Try again."
                    )
                )
            )
            .finally(() => setLoading(false));
    }, [isActive]);

    // Google sends people back here with how the linking went.
    const outcome = searchParams.get('google');
    useEffect(() => {
        if (!isActive || !outcome) return;
        const problems: Record<string, string> = {
            declined: t(
                'google.outcome.declined',
                'Google Calendar was not linked.'
            ),
            expired: t(
                'google.outcome.expired',
                'That took too long. Try linking again.'
            ),
            permission: t(
                'google.outcome.permission',
                'Tick every calendar permission on the Google page to link it.'
            ),
            failed: t(
                'google.outcome.failed',
                'Google did not complete the link. Try again.'
            ),
        };
        if (outcome === 'linked') {
            showSuccessToast(
                t('google.outcome.linked', 'Google Calendar is linked.')
            );
        } else if (problems[outcome]) {
            showErrorToast(problems[outcome]);
        }
        setSearchParams(
            (params) => {
                params.delete('google');
                return params;
            },
            { replace: true }
        );
    }, [isActive, outcome]);

    if (!isActive) return null;

    return (
        <div>
            <h3 className="mb-6 flex items-center text-xl font-semibold text-gray-900 dark:text-white">
                <CalendarDaysIcon className="mr-3 h-6 w-6 text-blue-500" />
                {t('profile.calendars.title', 'Calendars')}
            </h3>

            <p className="mb-6 text-sm text-gray-600 dark:text-gray-300">
                {t(
                    'profile.calendars.description',
                    'Show your events next to your day plan and on the Calendar page.'
                )}
            </p>

            <GoogleCalendars
                overview={google}
                onChange={setGoogle}
                onFeedRemoved={(uid) =>
                    setFeeds((current) =>
                        current.filter((feed) => feed.uid !== uid)
                    )
                }
            />

            <CalendarFeedsManager
                feeds={feeds}
                loading={loading}
                onFeedsChange={(update) => setFeeds(update)}
            />
        </div>
    );
};

export default CalendarFeedsTab;
