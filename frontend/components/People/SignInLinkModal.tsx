import React, { useState } from 'react';
import { getIntlLocale } from '../../utils/dateUtils';
import { useTranslation } from 'react-i18next';
import { FORM, buttonClass } from '../../constants/formClasses';
import Button from '../Shared/Button';
import Dialog from '../Shared/Dialog';
import {
    createSignInLink,
    revokeSignInLink,
    SignInLink,
} from '../../utils/membersService';

interface SignInLinkModalProps {
    memberId: number;
    memberName: string;
    onClose: () => void;
}

// Creates the link that lets a member without an email sign in, shows it once
// so it can be handed over, and takes access back. The link cannot be shown
// again later: only a hash of it is kept.
const SignInLinkModal: React.FC<SignInLinkModalProps> = ({
    memberId,
    memberName,
    onClose,
}) => {
    const { t } = useTranslation();
    const [link, setLink] = useState<SignInLink | null>(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [message, setMessage] = useState<string | null>(null);

    const run = async (work: () => Promise<void>, failed: string) => {
        setBusy(true);
        setError(null);
        setMessage(null);
        try {
            await work();
        } catch (err: unknown) {
            setError(err instanceof Error ? err.message : failed);
        } finally {
            setBusy(false);
        }
    };

    const handleCreate = () =>
        run(
            async () => {
                setLink(await createSignInLink(memberId));
            },
            t(
                'signInLink.failedToCreate',
                "Couldn't create the link. Try again."
            )
        );

    const handleRevoke = () =>
        run(
            async () => {
                await revokeSignInLink(memberId);
                setLink(null);
                setMessage(
                    t(
                        'signInLink.revoked',
                        'Access taken back. {{name}} is signed out everywhere and the link no longer works.',
                        { name: memberName }
                    )
                );
            },
            t(
                'signInLink.failedToRevoke',
                "Couldn't take access back. Try again."
            )
        );

    // On the address this browser reached the app at, which is where the
    // person opening the link can reach it too, unlike a configured address
    // such as localhost.
    const shownUrl = link ? `${window.location.origin}${link.path}` : '';

    const handleCopy = () =>
        run(
            async () => {
                if (!link) return;
                await navigator.clipboard.writeText(shownUrl);
                setMessage(t('signInLink.copied', 'Link copied'));
            },
            t(
                'signInLink.failedToCopy',
                "Couldn't copy the link, select it and copy it by hand. Try again."
            )
        );

    return (
        <Dialog
            title={t('signInLink.title', 'Sign-in Link for {{name}}', {
                name: memberName,
            })}
            description={t(
                'signInLink.intro',
                '{{name}} has no email, so this link is how they sign in. Send it to them yourself. It works once, for 24 hours, and keeps them signed in for 30 days.',
                { name: memberName }
            )}
            onClose={onClose}
            size="sm"
            backdropTestId="sign-in-link-modal"
            footer={
                <>
                    <Button
                        variant="ghost"
                        onClick={handleRevoke}
                        disabled={busy}
                        data-testid="sign-in-link-revoke"
                        className="mr-auto text-red-600 dark:text-red-400"
                    >
                        {t('signInLink.revoke', 'Take Access Back')}
                    </Button>
                    <Button variant="secondary" onClick={onClose}>
                        {t('common.close', 'Close')}
                    </Button>
                    <Button
                        onClick={handleCreate}
                        disabled={busy}
                        data-testid="sign-in-link-create"
                    >
                        {link
                            ? t('signInLink.createNew', 'Create a New Link')
                            : t('signInLink.create', 'Create Link')}
                    </Button>
                </>
            }
        >
            {(link || message || error) && (
                <>
                    {link && (
                        <div className="space-y-2 mb-4">
                            <input
                                type="text"
                                readOnly
                                value={shownUrl}
                                onFocus={(e) => e.currentTarget.select()}
                                className={`${FORM.input} w-full`}
                                data-testid="sign-in-link-url"
                            />
                            <p
                                className="text-xs text-gray-500 dark:text-gray-400"
                                data-testid="sign-in-link-expiry"
                            >
                                {t(
                                    'signInLink.expires',
                                    'Valid until {{date}}. Shown only now: create a new link if you lose it.',
                                    {
                                        date: new Date(
                                            link.expires_at
                                        ).toLocaleString(getIntlLocale(), {
                                            dateStyle: 'medium',
                                            timeStyle: 'short',
                                        }),
                                    }
                                )}
                            </p>
                            <button
                                type="button"
                                onClick={handleCopy}
                                disabled={busy}
                                data-testid="sign-in-link-copy"
                                className={buttonClass()}
                            >
                                {t('signInLink.copy', 'Copy Link')}
                            </button>
                        </div>
                    )}

                    {message && (
                        <div
                            className="text-sm text-green-700 dark:text-green-400 mb-3"
                            role="status"
                        >
                            {message}
                        </div>
                    )}
                    {error && (
                        <div
                            className="text-sm text-red-600 dark:text-red-400 mb-3"
                            role="alert"
                        >
                            {error}
                        </div>
                    )}
                </>
            )}
        </Dialog>
    );
};

export default SignInLinkModal;
