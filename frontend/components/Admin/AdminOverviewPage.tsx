import React, { useCallback, useEffect, useState } from 'react';
import { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import {
    ExclamationCircleIcon,
    ExclamationTriangleIcon,
    InformationCircleIcon,
} from '@heroicons/react/24/outline';
import {
    ActivityEvent,
    AttentionItem,
    fetchActivity,
    fetchSystemStatus,
    SystemStatus,
} from '../../utils/adminService';
import ActivityList from './ActivityList';
import { formatBytes, formatUptime } from './format';
import {
    AdminEmpty,
    AdminError,
    AdminPage,
    AdminRow,
    AdminSection,
    AdminSkeleton,
    BUTTON,
    LINK,
    MUTED,
} from './ui';

interface Advice {
    title: string;
    body: string;
    to: string;
    action: string;
}

const adviceFor = (t: TFunction, item: AttentionItem): Advice | null => {
    const count = item.count ?? 0;
    const system = {
        to: '/admin/system',
        action: t('adminArea.attention.openSystem', 'Open System'),
    };
    switch (item.key) {
        case 'migrations_pending':
            return {
                title: t(
                    'adminArea.attention.migrations',
                    'The database is behind this version'
                ),
                body: t(
                    'adminArea.attention.migrationsBody',
                    'Restart the server to run {{count}} pending migrations.',
                    {
                        count,
                        defaultValue_one:
                            'Restart the server to run {{count}} pending migration.',
                    }
                ),
                ...system,
            };
        case 'uploads_not_writable':
            return {
                title: t(
                    'adminArea.attention.uploads',
                    'Uploads cannot be saved'
                ),
                body: t(
                    'adminArea.attention.uploadsBody',
                    'The server cannot write to {{path}}. Fix the folder permissions or the volume.',
                    { path: item.path }
                ),
                ...system,
            };
        case 'disk_low':
            return {
                title: t('adminArea.attention.disk', 'The disk is almost full'),
                body: t(
                    'adminArea.attention.diskBody',
                    '{{free}} left where uploads are stored.',
                    { free: formatBytes(item.free_bytes ?? 0) }
                ),
                ...system,
            };
        case 'no_sign_in_method':
            return {
                title: t('adminArea.attention.noSignIn', 'Nobody can sign in'),
                body: t(
                    'adminArea.attention.noSignInBody',
                    'Password sign-in and single sign-on are both off. Turn one on before your session ends.'
                ),
                to: '/admin/sign-in',
                action: t('adminArea.attention.openSignIn', 'Open Sign-In'),
            };
        case 'encryption_key_missing':
            return {
                title: t(
                    'adminArea.attention.encryption',
                    'No encryption key is set'
                ),
                body: t(
                    'adminArea.attention.encryptionBody',
                    'SSO secrets and calendar addresses cannot be saved. Set TUDUDI_ENCRYPTION_KEY and restart.'
                ),
                ...system,
            };
        case 'scheduler_off':
            return {
                title: t(
                    'adminArea.attention.scheduler',
                    'Background jobs are off'
                ),
                body: t(
                    'adminArea.attention.schedulerBody',
                    'Reminders and recurring tasks do not run while DISABLE_SCHEDULER is true.'
                ),
                ...system,
            };
        case 'registration_without_email':
            return {
                title: t(
                    'adminArea.attention.registrationEmail',
                    'Registration is on, but nobody can finish it'
                ),
                body: t(
                    'adminArea.attention.registrationEmailBody',
                    'New accounts confirm their address by email, and email is not set up.'
                ),
                to: '/admin/sign-in',
                action: t('adminArea.attention.openSignIn', 'Open Sign-In'),
            };
        case 'email_incomplete':
            return {
                title: t(
                    'adminArea.attention.emailIncomplete',
                    'Email is on, but not fully set up'
                ),
                body: t(
                    'adminArea.attention.emailIncompleteBody',
                    'The mail server or the sender address is missing.'
                ),
                to: '/admin/email',
                action: t('adminArea.attention.openEmail', 'Open Email'),
            };
        case 'emails_failed':
            return {
                title: t(
                    'adminArea.attention.emailsFailed',
                    '{{count}} account emails failed this week',
                    {
                        count,
                        defaultValue_one:
                            '{{count}} account email failed this week',
                    }
                ),
                body: t(
                    'adminArea.attention.emailsFailedBody',
                    'Invitations and password resets are among the emails that may not have arrived.'
                ),
                to: '/admin/email',
                action: t('adminArea.attention.seeEmails', 'See Failures'),
            };
        case 'failed_sign_ins':
            return {
                title: t(
                    'adminArea.attention.failedSignIns',
                    '{{count}} failed sign-ins in the last day',
                    { count }
                ),
                body: t(
                    'adminArea.attention.failedSignInsBody',
                    'Check whether they target one account or come from one address.'
                ),
                to: '/admin/activity?show=failed',
                action: t('adminArea.attention.seeSignIns', 'See Sign-Ins'),
            };
        case 'admins_without_mfa':
            return {
                title: t(
                    'adminArea.attention.adminsMfa',
                    '{{count}} admins sign in with only a password',
                    {
                        count,
                        defaultValue_one:
                            '{{count}} admin signs in with only a password',
                    }
                ),
                body: t(
                    'adminArea.attention.adminsMfaBody',
                    'Each admin can turn on two-factor sign-in in their own profile.'
                ),
                to: '/admin/users?show=admins',
                action: t('adminArea.attention.seeAdmins', 'See Admins'),
            };
        case 'registration_open':
            return {
                title: t(
                    'adminArea.attention.registration',
                    'Anyone can create an account'
                ),
                body: t(
                    'adminArea.attention.registrationBody',
                    'Registration is on for everyone who can reach this server.'
                ),
                to: '/admin/sign-in',
                action: t('adminArea.attention.openSignIn', 'Open Sign-In'),
            };
        case 'invites_pending':
            return {
                title: t(
                    'adminArea.attention.invites',
                    '{{count}} invited people have not signed in',
                    {
                        count,
                        defaultValue_one:
                            '{{count}} invited person has not signed in',
                    }
                ),
                body: t(
                    'adminArea.attention.invitesBody',
                    'Open an account to send the invitation again or delete it.'
                ),
                to: '/admin/users?show=invited',
                action: t('adminArea.attention.seeInvites', 'See Invitations'),
            };
        case 'feedback_open':
            return {
                title: t(
                    'adminArea.attention.feedback',
                    '{{count}} feedback messages are open',
                    {
                        count,
                        defaultValue_one: '{{count}} feedback message is open',
                    }
                ),
                body: t(
                    'adminArea.attention.feedbackBody',
                    'Resolve each one once it is handled.'
                ),
                to: '/admin/feedback',
                action: t('adminArea.attention.openFeedback', 'Open Feedback'),
            };
        default:
            return null;
    }
};

const SEVERITY = {
    error: {
        Icon: ExclamationCircleIcon,
        color: 'text-red-600 dark:text-red-400',
    },
    warning: {
        Icon: ExclamationTriangleIcon,
        color: 'text-amber-600 dark:text-amber-400',
    },
    info: { Icon: InformationCircleIcon, color: MUTED },
};

// Opens on what needs doing. The numbers live on the pages they belong to.
const AdminOverviewPage: React.FC = () => {
    const { t } = useTranslation();
    const [status, setStatus] = useState<SystemStatus | null>(null);
    const [changes, setChanges] = useState<ActivityEvent[] | null>(null);
    const [error, setError] = useState<string | null>(null);

    const load = useCallback(async () => {
        setError(null);
        try {
            const [system, activity] = await Promise.all([
                fetchSystemStatus(),
                fetchActivity({ category: 'admin', limit: 5 }),
            ]);
            setStatus(system);
            setChanges(activity.events);
        } catch (err: any) {
            setError(err.message);
        }
    }, []);

    useEffect(() => {
        load();
    }, [load]);

    const system = status?.system;
    const advice = (status?.attention ?? [])
        .map((item) => ({ item, words: adviceFor(t, item) }))
        .filter(
            (entry): entry is { item: AttentionItem; words: Advice } =>
                entry.words !== null
        );

    return (
        <AdminPage
            title={t('adminArea.overview.title', 'Overview')}
            testId="admin-overview-page"
            actions={
                <Link to="/admin/users?add=1" className={BUTTON.primary}>
                    {t('adminArea.users.add', 'Add User')}
                </Link>
            }
        >
            {error && <AdminError message={error} onRetry={load} />}
            {!status && !error && <AdminSkeleton rows={5} />}

            {status && (
                <AdminSection
                    title={t('adminArea.overview.attention', 'Needs Attention')}
                    testId="admin-attention"
                >
                    {advice.length === 0 && (
                        <AdminEmpty testId="admin-attention-empty">
                            {t(
                                'adminArea.overview.nothing',
                                'No open problems, invitations or feedback.'
                            )}
                        </AdminEmpty>
                    )}
                    {advice.map(({ item, words }) => {
                        const { Icon, color } = SEVERITY[item.severity];
                        return (
                            <div
                                key={item.key}
                                className="flex flex-wrap items-start gap-x-3 gap-y-2 px-4 py-3"
                                data-testid={`attention-${item.key}`}
                            >
                                <Icon
                                    className={`h-5 w-5 shrink-0 ${color}`}
                                    aria-hidden="true"
                                />
                                <div className="min-w-0 flex-1 basis-52 text-sm">
                                    <div className="font-medium text-gray-900 dark:text-gray-100">
                                        {words.title}
                                    </div>
                                    <div
                                        className={`mt-0.5 break-words ${MUTED}`}
                                    >
                                        {words.body}
                                    </div>
                                </div>
                                <Link
                                    to={words.to}
                                    className={BUTTON.secondary}
                                >
                                    {words.action}
                                </Link>
                            </div>
                        );
                    })}
                </AdminSection>
            )}

            {changes && (
                <AdminSection
                    title={t('adminArea.overview.changes', 'Recent Changes')}
                    action={
                        <Link
                            to="/admin/activity"
                            className={`text-sm ${LINK}`}
                        >
                            {t('adminArea.overview.seeAll', 'See All Activity')}
                        </Link>
                    }
                >
                    {changes.length === 0 ? (
                        <AdminEmpty>
                            {t(
                                'adminArea.overview.noChanges',
                                'Changes admins make to accounts and settings are listed here.'
                            )}
                        </AdminEmpty>
                    ) : (
                        <ActivityList events={changes} />
                    )}
                </AdminSection>
            )}

            {system && (
                <AdminSection title={t('adminArea.overview.server', 'Server')}>
                    <AdminRow label={t('adminArea.system.version', 'Version')}>
                        {system.version}
                    </AdminRow>
                    <AdminRow
                        label={t('adminArea.system.uptime', 'Running for')}
                    >
                        {formatUptime(system.uptime_seconds)}
                    </AdminRow>
                    <AdminRow label={t('adminArea.signIn.methods', 'Sign-in')}>
                        {[
                            system.sign_in.password_enabled &&
                                t('adminArea.signIn.password', 'Password'),
                            ...system.sign_in.sso_providers,
                        ]
                            .filter(Boolean)
                            .join(', ') || t('adminArea.none', 'None')}
                    </AdminRow>
                    <AdminRow label={t('adminArea.nav.email', 'Email')}>
                        {system.email.enabled
                            ? t('adminArea.on', 'On')
                            : t('adminArea.notSetUp', 'Not set up')}
                    </AdminRow>
                </AdminSection>
            )}
        </AdminPage>
    );
};

export default AdminOverviewPage;
