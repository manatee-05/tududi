import React, { useCallback, useEffect, useState } from 'react';
import { Link, Navigate, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { getApiPath } from '../../config/paths';
import {
    peekInvitation,
    startInvitationSignIn,
} from '../../utils/invitationService';
import { Skeleton } from '../Shared/Skeleton';
import AuthPageShell from './AuthPageShell';
import AuthMessage from './AuthMessage';
import OIDCProviderButtons, { OIDCProvider } from './OIDCProviderButtons';
import { AUTH_LINK, AUTH_PRIMARY, AUTH_SECONDARY } from './AuthField';

type Stage = 'checking' | 'ready' | 'invalid' | 'failed';

const readJson = async (path: string) => {
    const response = await fetch(getApiPath(path), { credentials: 'include' });
    if (!response.ok) throw new Error(`${path}: ${response.status}`);
    return response.json();
};

// Where the link in an invitation email lands. Manatee ID (or whichever
// single sign-on the server has) comes first and a password second, where
// passwords are allowed. Opening the page does not use the invitation up, so
// a mail scanner that follows the link does no harm.
const Invitation: React.FC = () => {
    const { t } = useTranslation();
    const [searchParams] = useSearchParams();
    const token = searchParams.get('token') || '';
    const [stage, setStage] = useState<Stage>('checking');
    const [email, setEmail] = useState('');
    const [providers, setProviders] = useState<OIDCProvider[]>([]);
    const [passwordAllowed, setPasswordAllowed] = useState(false);
    const [starting, setStarting] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const load = useCallback(async () => {
        if (!token) {
            setStage('invalid');
            return;
        }
        setStage('checking');
        try {
            const [invitation, sso, password] = await Promise.all([
                peekInvitation(token),
                readJson('oidc/providers'),
                readJson('password-auth-status'),
            ]);
            if (!invitation) {
                setStage('invalid');
                return;
            }
            setEmail(invitation.email);
            setProviders(sso.providers || []);
            setPasswordAllowed(password.enabled === true);
            setStage('ready');
        } catch (err) {
            console.error('Error loading the invitation:', err);
            setStage('failed');
        }
    }, [token]);

    useEffect(() => {
        load();
    }, [load]);

    const join = async (slug: string) => {
        setStarting(true);
        setError(null);
        try {
            const address = await startInvitationSignIn(slug, token);
            if (address) {
                window.location.assign(address);
                return;
            }
            setStage('invalid');
        } catch (err) {
            setError((err as Error).message);
        }
        setStarting(false);
    };

    const passwordPage = `/reset-password?token=${encodeURIComponent(token)}`;
    if (stage === 'ready' && providers.length === 0 && passwordAllowed) {
        return <Navigate to={passwordPage} replace />;
    }

    return (
        <AuthPageShell
            title={t('invitation.title', 'Join Tasks')}
            titleTestId="invitation-heading"
        >
            {stage === 'checking' && <Skeleton kind="lines" />}

            {stage === 'failed' && (
                <>
                    <p className="mb-4 text-sm text-gray-600 dark:text-gray-300">
                        {t(
                            'invitation.failed',
                            "Couldn't load your invitation. Check your connection and try again."
                        )}
                    </p>
                    <button
                        type="button"
                        onClick={load}
                        className={AUTH_PRIMARY}
                    >
                        {t('common.retry', 'Try Again')}
                    </button>
                </>
            )}

            {stage === 'invalid' && (
                <div data-testid="invitation-invalid">
                    <p className="mb-6 text-sm text-gray-600 dark:text-gray-300">
                        {t(
                            'invitation.invalid',
                            'This invitation has expired or was already used. If you have joined, sign in. If not, ask the person who sent it for a new one.'
                        )}
                    </p>
                    <Link to="/login" className={AUTH_LINK}>
                        {t('auth.back_to_login', 'Back to Sign In')}
                    </Link>
                </div>
            )}

            {stage === 'ready' && (
                <>
                    {error && (
                        <AuthMessage tone="error" testId="invitation-error">
                            {error}
                        </AuthMessage>
                    )}
                    <p
                        className="mb-6 text-sm text-gray-600 dark:text-gray-300"
                        data-testid="invitation-email"
                    >
                        {t(
                            'invitation.intro',
                            'This invitation is for {{email}}. Choose how you want to sign in from now on.',
                            { email }
                        )}
                    </p>
                    <OIDCProviderButtons
                        providers={providers}
                        mode="continue"
                        onSelect={join}
                        disabled={starting}
                    />
                    {passwordAllowed && (
                        <Link
                            to={passwordPage}
                            className={`mt-3 ${AUTH_SECONDARY}`}
                            data-testid="invitation-use-password"
                        >
                            {t(
                                'auth.use_email_password',
                                'Use Email and Password'
                            )}
                        </Link>
                    )}
                </>
            )}
        </AuthPageShell>
    );
};

export default Invitation;
