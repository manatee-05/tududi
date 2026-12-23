import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { useToast } from '../Shared/ToastContext';
import {
    EmailStatus,
    fetchEmailStatus,
    sendTestEmail,
} from '../../utils/adminService';
import { formatDateTime, formatWhen } from './format';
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

const AdminEmailPage: React.FC = () => {
    const { t } = useTranslation();
    const { showSuccessToast } = useToast();
    const [status, setStatus] = useState<EmailStatus | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [testing, setTesting] = useState(false);
    const [testError, setTestError] = useState<string | null>(null);

    const load = useCallback(async () => {
        setError(null);
        try {
            setStatus(await fetchEmailStatus());
        } catch (err: any) {
            setError(err.message);
        }
    }, []);

    useEffect(() => {
        load();
    }, [load]);

    const test = async () => {
        setTesting(true);
        setTestError(null);
        try {
            const result = await sendTestEmail();
            if (result.sent) {
                showSuccessToast(
                    t('adminArea.email.testSent', 'Test email sent to {{to}}', {
                        to: result.to,
                    })
                );
            } else {
                setTestError(
                    t(
                        'adminArea.email.testFailed',
                        'The mail server refused: {{reason}}',
                        { reason: result.error ?? '' }
                    )
                );
            }
        } catch (err: any) {
            setTestError(err.message);
        } finally {
            setTesting(false);
        }
    };

    return (
        <AdminPage
            title={t('adminArea.email.title', 'Email')}
            description={t(
                'adminArea.email.description',
                'Sends invitations, password resets and reminders.'
            )}
            testId="admin-email-page"
            actions={
                status?.enabled ? (
                    <button
                        type="button"
                        className={BUTTON.primary}
                        onClick={test}
                        disabled={testing}
                        data-testid="email-test"
                    >
                        {t('adminArea.email.sendTest', 'Send Test Email')}
                    </button>
                ) : undefined
            }
        >
            {error && <AdminError message={error} onRetry={load} />}
            {testError && <AdminError message={testError} />}
            {!status && !error && <AdminSkeleton rows={4} />}

            {status && !status.enabled && (
                <AdminSection
                    title={t('adminArea.email.setUp', 'Set Up Email')}
                    testId="email-off"
                >
                    <div className="space-y-3 px-4 py-4 text-sm">
                        <p className="text-gray-900 dark:text-gray-100">
                            {t(
                                'adminArea.email.off',
                                'Email is off. Until it is on, give new people a password or a sign-in link yourself, and leave registration off.'
                            )}
                        </p>
                        <p className={MUTED}>
                            {t(
                                'adminArea.email.offHow',
                                'Set these in the environment of the server, then restart it.'
                            )}
                        </p>
                        <pre className="overflow-x-auto rounded-lg bg-gray-100 p-3 text-xs text-gray-900 dark:bg-gray-800 dark:text-gray-100">
                            {[
                                'ENABLE_EMAIL=true',
                                'EMAIL_SMTP_HOST=smtp.example.com',
                                'EMAIL_SMTP_PORT=587',
                                'EMAIL_SMTP_USERNAME=',
                                'EMAIL_SMTP_PASSWORD=',
                                'EMAIL_FROM_ADDRESS=tasks@example.com',
                            ].join('\n')}
                        </pre>
                    </div>
                </AdminSection>
            )}

            {status?.enabled && (
                <AdminSection
                    title={t('adminArea.email.server', 'Mail Server')}
                    description={t(
                        'adminArea.email.serverHint',
                        'Set in the environment of the server.'
                    )}
                >
                    <AdminRow label={t('adminArea.email.host', 'Server')}>
                        {status.host
                            ? `${status.host}:${status.port}`
                            : t('adminArea.notSet', 'Not set')}
                    </AdminRow>
                    <AdminRow label={t('adminArea.email.from', 'Sent from')}>
                        {status.from || t('adminArea.notSet', 'Not set')}
                    </AdminRow>
                    <AdminRow
                        label={t(
                            'adminArea.email.account',
                            'User name and password'
                        )}
                    >
                        {status.signs_in
                            ? t('adminArea.set', 'Set')
                            : t('adminArea.notSet', 'Not set')}
                    </AdminRow>
                </AdminSection>
            )}

            {status && (status.enabled || status.failures.length > 0) && (
                <AdminSection
                    title={t('adminArea.email.failures', 'Failed Emails')}
                    testId="email-failures"
                >
                    {status.failures.length === 0 && (
                        <AdminEmpty>
                            {t(
                                'adminArea.email.noFailures',
                                'Every account email so far was accepted by the mail server.'
                            )}
                        </AdminEmpty>
                    )}
                    {status.failures.map((failure) => (
                        <AdminRow
                            key={failure.id}
                            label={
                                <>
                                    {failure.subject}
                                    {': '}
                                    <Link
                                        to={`/admin/users/${failure.user_id}`}
                                        className={LINK}
                                    >
                                        {failure.recipient}
                                    </Link>
                                </>
                            }
                            hint={failure.error}
                        >
                            <time
                                dateTime={failure.at}
                                title={formatDateTime(failure.at)}
                                className={MUTED}
                            >
                                {formatWhen(failure.at)}
                            </time>
                        </AdminRow>
                    ))}
                </AdminSection>
            )}
        </AdminPage>
    );
};

export default AdminEmailPage;
