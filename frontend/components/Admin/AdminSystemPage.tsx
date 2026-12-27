import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
    fetchSystemStatus,
    StorageInfo,
    SystemInfo,
} from '../../utils/adminService';
import { formatBytes, formatUptime } from './format';
import {
    AdminError,
    AdminPage,
    AdminRow,
    AdminSection,
    AdminSkeleton,
    BUTTON,
} from './ui';

const Problem: React.FC<{ children: React.ReactNode }> = ({ children }) => (
    <span className="font-medium text-red-700 dark:text-red-400">
        {children}
    </span>
);

const AdminSystemPage: React.FC = () => {
    const { t } = useTranslation();
    const [system, setSystem] = useState<SystemInfo | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [checking, setChecking] = useState(false);

    const load = useCallback(async () => {
        setError(null);
        setChecking(true);
        try {
            setSystem((await fetchSystemStatus()).system);
        } catch (err: any) {
            setError(err.message);
        } finally {
            setChecking(false);
        }
    }, []);

    useEffect(() => {
        load();
    }, [load]);

    const migrations = system?.database.pending_migrations;
    const pending = migrations ?? [];

    const storage = (label: string, info: StorageInfo) => (
        <AdminRow label={label} hint={info.path}>
            {!info.writable ? (
                <Problem>
                    {t('adminArea.system.notWritable', 'Cannot be written to')}
                </Problem>
            ) : info.free_bytes !== null ? (
                t('adminArea.system.free', '{{size}} free', {
                    size: formatBytes(info.free_bytes),
                })
            ) : (
                t('adminArea.system.writable', 'Writable')
            )}
        </AdminRow>
    );

    return (
        <AdminPage
            title={t('adminArea.system.title', 'System')}
            description={t(
                'adminArea.system.description',
                'The state of the server. These settings come from its environment variables and change with a restart.'
            )}
            testId="admin-system-page"
            actions={
                <button
                    type="button"
                    className={BUTTON.secondary}
                    onClick={load}
                    disabled={checking}
                >
                    {t('adminArea.system.checkAgain', 'Check Again')}
                </button>
            }
        >
            {error && <AdminError message={error} onRetry={load} />}
            {!system && !error && <AdminSkeleton rows={6} />}
            {system && (
                <>
                    <AdminSection
                        title={t('adminArea.system.app', 'Application')}
                    >
                        <AdminRow
                            label={t('adminArea.system.version', 'Version')}
                        >
                            {system.version}
                        </AdminRow>
                        <AdminRow
                            label={t('adminArea.system.address', 'Address')}
                            hint={t(
                                'adminArea.system.addressHint',
                                'Links in emails open here. Set with FRONTEND_URL.'
                            )}
                        >
                            {system.address}
                        </AdminRow>
                        <AdminRow
                            label={t('adminArea.system.uptime', 'Running for')}
                        >
                            {formatUptime(system.uptime_seconds)}
                        </AdminRow>
                        <AdminRow label="Node.js">{system.node}</AdminRow>
                    </AdminSection>

                    <AdminSection
                        title={t('adminArea.system.database', 'Database')}
                    >
                        <AdminRow
                            label={t(
                                'adminArea.system.connection',
                                'Connection'
                            )}
                        >
                            {system.database.latency_ms === null ? (
                                <Problem>
                                    {t(
                                        'adminArea.system.noAnswer',
                                        'Not answering'
                                    )}
                                </Problem>
                            ) : (
                                t(
                                    'adminArea.system.answers',
                                    'Answers in {{ms}} ms',
                                    { ms: system.database.latency_ms }
                                )
                            )}
                        </AdminRow>
                        <AdminRow
                            label={t(
                                'adminArea.system.migrations',
                                'Migrations'
                            )}
                            hint={
                                pending.length > 0
                                    ? pending.join(', ')
                                    : undefined
                            }
                        >
                            {pending.length > 0 ? (
                                <Problem>
                                    {t(
                                        'adminArea.system.pending',
                                        '{{count}} pending',
                                        {
                                            count: pending.length,
                                        }
                                    )}
                                </Problem>
                            ) : !migrations ? (
                                t(
                                    'adminArea.system.notRecorded',
                                    'Not recorded'
                                )
                            ) : (
                                t('adminArea.system.upToDate', 'Up to date')
                            )}
                        </AdminRow>
                        {system.database.size_bytes !== null && (
                            <AdminRow
                                label={t('adminArea.system.size', 'Size')}
                            >
                                {formatBytes(system.database.size_bytes)}
                            </AdminRow>
                        )}
                        {system.database.version && (
                            <AdminRow label="PostgreSQL">
                                {system.database.version}
                            </AdminRow>
                        )}
                    </AdminSection>

                    <AdminSection
                        title={t('adminArea.system.storage', 'Storage')}
                    >
                        {storage(
                            t('adminArea.system.uploads', 'Uploaded files'),
                            system.storage.uploads
                        )}
                        {storage(
                            t('adminArea.system.backups', 'Backups'),
                            system.storage.backups
                        )}
                    </AdminSection>

                    <AdminSection
                        title={t('adminArea.system.services', 'Services')}
                    >
                        <AdminRow
                            label={t(
                                'adminArea.system.scheduler',
                                'Background jobs'
                            )}
                            hint={t(
                                'adminArea.system.schedulerHint',
                                'Reminders, recurring tasks and calendar sync. Set with DISABLE_SCHEDULER.'
                            )}
                        >
                            {system.scheduler_enabled ? (
                                t('adminArea.on', 'On')
                            ) : (
                                <Problem>{t('adminArea.off', 'Off')}</Problem>
                            )}
                        </AdminRow>
                        <AdminRow
                            label={t(
                                'adminArea.system.encryption',
                                'Encryption key'
                            )}
                            hint={t(
                                'adminArea.system.encryptionHint',
                                'Protects SSO secrets and calendar addresses. Set with TUDUDI_ENCRYPTION_KEY.'
                            )}
                        >
                            {system.encryption_key ? (
                                t('adminArea.system.keySet', 'Set')
                            ) : (
                                <Problem>
                                    {t(
                                        'adminArea.system.keyMissing',
                                        'Not set'
                                    )}
                                </Problem>
                            )}
                        </AdminRow>
                    </AdminSection>
                </>
            )}
        </AdminPage>
    );
};

export default AdminSystemPage;
