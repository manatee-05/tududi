import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
    BlogStatus,
    fetchBlogStatus,
    saveBlogNote,
} from '../../utils/blogService';
import { useToast } from '../Shared/ToastContext';
import {
    AdminConfirm,
    AdminEmpty,
    AdminError,
    AdminPage,
    AdminRow,
    AdminSection,
    AdminSkeleton,
    BUTTON,
    INPUT,
    LINK,
} from './ui';

// Where the admin picks the note the blog is built from.
const AdminBlogPage: React.FC = () => {
    const { t } = useTranslation();
    const { showSuccessToast } = useToast();
    const [status, setStatus] = useState<BlogStatus | null>(null);
    const [value, setValue] = useState('');
    const [saving, setSaving] = useState(false);
    const [turningOff, setTurningOff] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const show = (result: BlogStatus) => {
        setStatus(result);
        setValue(result.note_uid || '');
    };

    const load = useCallback(() => {
        setError(null);
        fetchBlogStatus()
            .then(show)
            .catch((err) => setError(err.message));
    }, []);

    useEffect(() => {
        load();
    }, [load]);

    const save = async (note: string) => {
        setSaving(true);
        setError(null);
        try {
            show(await saveBlogNote(note));
            showSuccessToast(
                note
                    ? t('adminArea.blog.saved', 'Front page saved')
                    : t('adminArea.blog.turnedOff', 'Blog turned off')
            );
        } catch (err: any) {
            setError(err.message);
        } finally {
            setSaving(false);
            setTurningOff(false);
        }
    };

    return (
        <AdminPage
            title={t('adminArea.blog.title', 'Blog')}
            description={t(
                'adminArea.blog.description',
                'One of your notes becomes the front page, and the public notes it links with [[Title]] become the posts.'
            )}
            testId="admin-blog-page"
        >
            {error && (
                <AdminError
                    message={error}
                    onRetry={status ? undefined : load}
                />
            )}
            {!status && !error && <AdminSkeleton rows={2} />}

            {status && (
                <AdminSection
                    title={t('adminArea.blog.frontPage', 'Front Page')}
                >
                    <form
                        className="px-4 py-4"
                        onSubmit={(e) => {
                            e.preventDefault();
                            save(value.trim());
                        }}
                    >
                        <label
                            htmlFor="admin-blog-note"
                            className="mb-1 block text-sm text-gray-900 dark:text-gray-100"
                        >
                            {t('adminArea.blog.note', 'Note link or ID')}
                        </label>
                        <div className="flex flex-wrap gap-2">
                            <input
                                id="admin-blog-note"
                                type="text"
                                value={value}
                                onChange={(e) => setValue(e.target.value)}
                                className={`${INPUT} min-w-0 flex-1 basis-56`}
                                data-testid="admin-blog-input"
                            />
                            <button
                                type="submit"
                                disabled={saving || !value.trim()}
                                className={BUTTON.primary}
                            >
                                {t('adminArea.blog.save', 'Save Front Page')}
                            </button>
                            {status.note_uid && (
                                <button
                                    type="button"
                                    disabled={saving}
                                    onClick={() => setTurningOff(true)}
                                    className={BUTTON.secondary}
                                >
                                    {t(
                                        'adminArea.blog.turnOff',
                                        'Turn Off Blog'
                                    )}
                                </button>
                            )}
                        </div>
                    </form>
                    {status.note && (
                        <AdminRow
                            label={status.note.title}
                            hint={
                                status.note.shared
                                    ? undefined
                                    : t(
                                          'adminArea.blog.notShared',
                                          'This note is private, so the blog is empty. Share the note publicly to publish it.'
                                      )
                            }
                            testId="admin-blog-note"
                        >
                            {status.note.shared
                                ? t('adminArea.blog.public', 'Public')
                                : t('adminArea.blog.private', 'Private')}
                        </AdminRow>
                    )}
                </AdminSection>
            )}

            {status?.note?.shared && (
                <AdminSection
                    title={t('adminArea.blog.posts', 'Posts')}
                    action={
                        <span className="flex gap-4 text-sm">
                            <Link to="/blog" className={LINK}>
                                {t('adminArea.blog.preview', 'Preview')}
                            </Link>
                            {status.blog_url && (
                                <a
                                    href={status.blog_url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className={LINK}
                                >
                                    {t('adminArea.blog.open', 'Open Blog')}
                                </a>
                            )}
                        </span>
                    }
                >
                    {status.posts.length === 0 && (
                        <AdminEmpty>
                            {t(
                                'adminArea.blog.noPosts',
                                'The front page links no public notes.'
                            )}
                        </AdminEmpty>
                    )}
                    {status.posts.map((post, index) => (
                        <AdminRow key={index} label={post.title} />
                    ))}
                </AdminSection>
            )}

            {turningOff && (
                <AdminConfirm
                    title={t('adminArea.blog.offTitle', 'Turn off the blog?')}
                    message={t(
                        'adminArea.blog.offBody',
                        'Visitors get an empty page. Your notes stay as they are.'
                    )}
                    confirmLabel={t('adminArea.blog.turnOff', 'Turn Off Blog')}
                    cancelLabel={t('adminArea.blog.keep', 'Keep Blog')}
                    onConfirm={() => save('')}
                    onCancel={() => setTurningOff(false)}
                />
            )}
        </AdminPage>
    );
};

export default AdminBlogPage;
