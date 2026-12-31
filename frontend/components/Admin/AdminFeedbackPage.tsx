import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useToast } from '../Shared/ToastContext';
import {
    fetchFeedback,
    setFeedbackResolved,
    deleteFeedback,
    FeedbackEntry,
    FeedbackStatus,
} from '../../utils/feedbackService';
import { describeBrowser, formatDateTime, formatWhen } from './format';
import {
    AdminConfirm,
    AdminEmpty,
    AdminPage,
    AdminSkeleton,
    BUTTON,
    CARD,
    SELECT,
    LINK,
    MUTED,
} from './ui';

const PAGE_SIZE = 50;

// Rows written before validation existed, or by hand, still must not
// become a javascript: or off-site link.
const isAppPath = (url: string) => /^\/(?![/\\])/.test(url);

// Everything users sent from the bug icon in the sidebar footer. Open items
// come first; resolving one moves it out of the way without losing it.
const AdminFeedbackPage: React.FC = () => {
    const { t } = useTranslation();
    const { showSuccessToast, showErrorToast } = useToast();
    const [entries, setEntries] = useState<FeedbackEntry[]>([]);
    const [total, setTotal] = useState(0);
    const [openCount, setOpenCount] = useState(0);
    const [status, setStatus] = useState<FeedbackStatus>('open');
    const [page, setPage] = useState(0);
    const [loading, setLoading] = useState(true);
    const [entryToDelete, setEntryToDelete] = useState<FeedbackEntry | null>(
        null
    );
    const load = useCallback(async () => {
        setLoading(true);
        try {
            const data = await fetchFeedback({
                status,
                limit: PAGE_SIZE,
                offset: page * PAGE_SIZE,
            });
            setEntries(data.feedback);
            setTotal(data.total);
            setOpenCount(data.open);
        } catch (err: any) {
            showErrorToast(
                err.message ||
                    t(
                        'errors.loadFeedback',
                        "Couldn't load feedback. Try again."
                    )
            );
        } finally {
            setLoading(false);
        }
    }, [status, page, showErrorToast]);

    useEffect(() => {
        load();
    }, [load]);

    const toggleResolved = async (entry: FeedbackEntry) => {
        try {
            await setFeedbackResolved(entry.id, !entry.resolved_at);
            await load();
        } catch (err: any) {
            showErrorToast(
                err.message ||
                    t(
                        'admin.feedback.updateFailed',
                        "Couldn't update. Try again."
                    )
            );
        }
    };

    const handleDelete = async () => {
        if (!entryToDelete) return;
        try {
            await deleteFeedback(entryToDelete.id);
            showSuccessToast(t('admin.feedback.deleted', 'Feedback deleted'));
            await load();
        } catch (err: any) {
            showErrorToast(
                err.message ||
                    t(
                        'admin.feedback.deleteFailed',
                        "Couldn't delete. Try again."
                    )
            );
        } finally {
            setEntryToDelete(null);
        }
    };

    const lastPage = Math.max(0, Math.ceil(total / PAGE_SIZE) - 1);

    return (
        <AdminPage
            title={t('adminArea.feedback.title', 'Feedback')}
            description={t(
                'adminArea.feedback.description',
                'Messages people sent with Send Feedback in the app.'
            )}
            actions={
                <select
                    aria-label={t('adminArea.feedback.filter', 'Show')}
                    value={status}
                    onChange={(e) => {
                        setStatus(e.target.value as FeedbackStatus);
                        setPage(0);
                    }}
                    className={SELECT}
                    data-testid="admin-feedback-filter"
                >
                    <option value="open">
                        {t('adminArea.feedback.open', 'Open ({{count}})', {
                            count: openCount,
                        })}
                    </option>
                    <option value="resolved">
                        {t('adminArea.feedback.resolved', 'Resolved')}
                    </option>
                    <option value="all">
                        {t('adminArea.feedback.all', 'All')}
                    </option>
                </select>
            }
        >
            {loading ? (
                <AdminSkeleton rows={4} />
            ) : (
                <div className={CARD}>
                    {entries.length === 0 && (
                        <AdminEmpty testId="admin-feedback-empty">
                            {status === 'open'
                                ? t(
                                      'adminArea.feedback.noneOpen',
                                      'No open feedback.'
                                  )
                                : t(
                                      'adminArea.feedback.none',
                                      'No feedback here.'
                                  )}
                        </AdminEmpty>
                    )}
                    <ul className="divide-y divide-gray-200 dark:divide-gray-800">
                        {entries.map((entry) => {
                            const resolved = Boolean(entry.resolved_at);
                            const sender =
                                entry.user?.name ||
                                entry.user?.email ||
                                t(
                                    'adminArea.feedback.deletedUser',
                                    'Deleted account'
                                );
                            return (
                                <li
                                    key={entry.id}
                                    className="px-4 py-4 text-sm"
                                    data-testid="admin-feedback-item"
                                >
                                    <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
                                        <span className="min-w-0 break-words">
                                            <span className="font-medium text-gray-900 dark:text-gray-100">
                                                {sender}
                                            </span>
                                            {entry.user?.name && (
                                                <span
                                                    className={`ml-2 ${MUTED}`}
                                                >
                                                    {entry.user.email}
                                                </span>
                                            )}
                                        </span>
                                        <time
                                            dateTime={entry.created_at}
                                            title={formatDateTime(
                                                entry.created_at
                                            )}
                                            className={MUTED}
                                        >
                                            {formatWhen(entry.created_at)}
                                        </time>
                                    </div>
                                    <p className="mt-2 max-w-2xl whitespace-pre-wrap break-words text-gray-900 dark:text-gray-100">
                                        {entry.message}
                                    </p>
                                    <p
                                        className={`mt-2 break-words ${MUTED}`}
                                        title={entry.user_agent || undefined}
                                    >
                                        {entry.page_url &&
                                            (isAppPath(entry.page_url) ? (
                                                <Link
                                                    to={entry.page_url}
                                                    className={`mr-3 ${LINK}`}
                                                >
                                                    {entry.page_url}
                                                </Link>
                                            ) : (
                                                <span className="mr-3">
                                                    {entry.page_url}
                                                </span>
                                            ))}
                                        {[
                                            describeBrowser(entry.user_agent),
                                            entry.app_version &&
                                                t(
                                                    'adminArea.feedback.version',
                                                    'version {{version}}',
                                                    {
                                                        version:
                                                            entry.app_version,
                                                    }
                                                ),
                                        ]
                                            .filter(Boolean)
                                            .join(', ')}
                                    </p>
                                    <div className="mt-3 flex gap-2">
                                        <button
                                            type="button"
                                            onClick={() =>
                                                toggleResolved(entry)
                                            }
                                            className={BUTTON.secondary}
                                            data-testid="admin-feedback-toggle"
                                        >
                                            {resolved
                                                ? t(
                                                      'adminArea.feedback.reopen',
                                                      'Reopen Feedback'
                                                  )
                                                : t(
                                                      'adminArea.feedback.resolve',
                                                      'Resolve Feedback'
                                                  )}
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() =>
                                                setEntryToDelete(entry)
                                            }
                                            className={BUTTON.quietDanger}
                                            data-testid="admin-feedback-delete"
                                        >
                                            {t(
                                                'actions.deleteFeedback',
                                                'Delete Feedback'
                                            )}
                                        </button>
                                    </div>
                                </li>
                            );
                        })}
                    </ul>
                </div>
            )}

            {total > PAGE_SIZE && (
                <div className="flex justify-end gap-2">
                    <button
                        type="button"
                        onClick={() => setPage((p) => Math.max(0, p - 1))}
                        disabled={page === 0 || loading}
                        className={BUTTON.secondary}
                    >
                        {t('common.previous', 'Previous')}
                    </button>
                    <button
                        type="button"
                        onClick={() =>
                            setPage((p) => Math.min(lastPage, p + 1))
                        }
                        disabled={page >= lastPage || loading}
                        className={BUTTON.secondary}
                    >
                        {t('common.next', 'Next')}
                    </button>
                </div>
            )}

            {entryToDelete && (
                <AdminConfirm
                    title={t(
                        'adminArea.feedback.deleteTitle',
                        'Delete this feedback?'
                    )}
                    message={t(
                        'adminArea.feedback.deleteBody',
                        'The message is gone for good. To keep it, resolve it instead.'
                    )}
                    confirmLabel={t(
                        'adminArea.feedback.delete',
                        'Delete Feedback'
                    )}
                    cancelLabel={t('adminArea.feedback.keep', 'Keep Feedback')}
                    onConfirm={handleDelete}
                    onCancel={() => setEntryToDelete(null)}
                />
            )}
        </AdminPage>
    );
};

export default AdminFeedbackPage;
