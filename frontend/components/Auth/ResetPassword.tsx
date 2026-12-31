import React, { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { getApiPath } from '../../config/paths';
import { getPostHeadersWithCsrf } from '../../utils/authUtils';
import { PASSWORD_MIN_LENGTH } from '../../utils/passwordPolicy';
import AuthPageShell from './AuthPageShell';
import AuthField, { AUTH_LINK, AUTH_PRIMARY } from './AuthField';
import AuthMessage from './AuthMessage';

const ResetPassword: React.FC = () => {
    const { t } = useTranslation();
    const [searchParams] = useSearchParams();
    const token = searchParams.get('token') || '';
    const [password, setPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [submitting, setSubmitting] = useState(false);
    const [done, setDone] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError(null);

        if (password !== confirmPassword) {
            setError(t('auth.passwords_not_match', 'Passwords do not match'));
            return;
        }
        if (password.length < PASSWORD_MIN_LENGTH) {
            setError(
                t('auth.password_too_short', {
                    defaultValue:
                        'Password must be at least {{count}} characters long',
                    count: PASSWORD_MIN_LENGTH,
                })
            );
            return;
        }

        setSubmitting(true);
        try {
            const response = await fetch(getApiPath('reset-password'), {
                method: 'POST',
                // A signed-in session (e.g. the admin who sent the invite,
                // in the same browser) makes the server require a CSRF token.
                headers: await getPostHeadersWithCsrf(),
                body: JSON.stringify({ token, password }),
                credentials: 'include',
            });
            const data = await response.json().catch(() => ({}));
            if (response.ok) {
                setDone(true);
            } else {
                setError(
                    data.error ||
                        t(
                            'auth.reset_failed',
                            'This reset link has expired or was already used. Request a new link.'
                        )
                );
            }
        } catch (err) {
            setError(t('auth.error_occurred', "That didn't work. Try again."));
            console.error('Error resetting password:', err);
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <AuthPageShell
            title={t('auth.reset_password_title', 'Choose a New Password')}
        >
            {!token ? (
                <div>
                    <p className="text-red-700 dark:text-red-300 mb-6">
                        {t(
                            'auth.reset_link_missing',
                            'This reset link is incomplete. Request a new one.'
                        )}
                    </p>
                    <Link to="/forgot-password" className={AUTH_LINK}>
                        {t('auth.request_new_link', 'Request a New Link')}
                    </Link>
                </div>
            ) : done ? (
                <div data-testid="reset-done">
                    <p className="text-sm text-gray-600 dark:text-gray-300 mb-6">
                        {t(
                            'auth.reset_password_done',
                            'Your password has been updated. You can sign in now.'
                        )}
                    </p>
                    <Link to="/login" className={AUTH_LINK}>
                        {t('auth.back_to_login', 'Back to Sign In')}
                    </Link>
                </div>
            ) : (
                <form onSubmit={handleSubmit}>
                    {error && (
                        <AuthMessage tone="error" testId="reset-error">
                            {error}
                        </AuthMessage>
                    )}
                    <AuthField
                        id="password"
                        label={t('auth.newPassword', 'New Password')}
                        type="password"
                        name="password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        data-testid="reset-password"
                        minLength={PASSWORD_MIN_LENGTH}
                        required
                    />
                    <AuthField
                        id="confirmPassword"
                        label={t('auth.confirmPassword', 'Confirm Password')}
                        type="password"
                        name="confirmPassword"
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        data-testid="reset-confirm-password"
                        required
                    />
                    <button
                        type="submit"
                        disabled={submitting}
                        className={AUTH_PRIMARY}
                        data-testid="reset-submit"
                    >
                        {t('auth.resetPassword', 'Reset Password')}
                    </button>
                </form>
            )}
        </AuthPageShell>
    );
};

export default ResetPassword;
