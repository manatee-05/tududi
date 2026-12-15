import React, { useEffect, useMemo, useState } from 'react';
import { Navigate, useLocation, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { DevicePhoneMobileIcon } from '@heroicons/react/24/outline';
import { getAssetPath } from '../../config/paths';
import {
    clearConsentPage,
    followRedirect,
    rememberConsentPage,
} from '../../utils/oauthService';
import {
    ANDROID_REDIRECT_URI,
    createMobilePairing,
    startProviderSignIn,
} from '../../utils/mobileService';
import { useReverify } from '../Auth/useReverify';

interface MobileConnectProps {
    isSignedIn: boolean;
    isDarkMode: boolean;
}

const CHALLENGE = /^[A-Za-z0-9_-]{43}$/;
const PROVIDER_SLUG = /^[a-z0-9][a-z0-9_-]{0,63}$/i;

// The page the Android app opens in a browser tab when the person signs in
// with SSO (or any way other than a password typed into the app). Once
// signed in here, "Connect" makes a one-time pairing code bound to the app's
// PKCE challenge and hands it back through tududi://auth.
const MobileConnect: React.FC<MobileConnectProps> = ({
    isSignedIn,
    isDarkMode,
}) => {
    const { t } = useTranslation();
    const location = useLocation();
    const [searchParams] = useSearchParams();
    const { runWithReverify, reverifyModal } = useReverify();
    const [error, setError] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);

    const redirectUri = searchParams.get('redirect_uri') || '';
    const state = searchParams.get('state') || '';
    const codeChallenge = searchParams.get('code_challenge') || '';
    const method = searchParams.get('code_challenge_method') || 'S256';
    const provider = searchParams.get('provider') || '';

    const valid = useMemo(
        () =>
            redirectUri === ANDROID_REDIRECT_URI &&
            CHALLENGE.test(codeChallenge) &&
            method === 'S256' &&
            state.length > 0 &&
            state.length <= 128,
        [redirectUri, codeChallenge, method, state]
    );

    useEffect(() => {
        if (isSignedIn) clearConsentPage();
    }, [isSignedIn]);

    useEffect(() => {
        if (isSignedIn || !valid || !PROVIDER_SLUG.test(provider)) return;
        rememberConsentPage(`${location.pathname}${location.search}`);
        startProviderSignIn(provider);
    }, [isSignedIn, valid, provider, location.pathname, location.search]);

    if (!isSignedIn) {
        if (valid && PROVIDER_SLUG.test(provider)) {
            return (
                <div className="bg-gray-100 dark:bg-gray-900 min-h-screen flex items-center justify-center text-gray-500 dark:text-gray-400">
                    {t('common.loading', 'Loading...')}
                </div>
            );
        }
        rememberConsentPage(`${location.pathname}${location.search}`);
        return <Navigate to="/login" replace />;
    }

    const backToApp = (params: Record<string, string>) => {
        const query = new URLSearchParams({ ...params, state });
        followRedirect(`${ANDROID_REDIRECT_URI}?${query.toString()}`);
    };

    const connect = async () => {
        setBusy(true);
        setError(null);
        try {
            const pairing = await runWithReverify(() =>
                createMobilePairing({ code_challenge: codeChallenge })
            );
            if (!pairing) {
                setBusy(false);
                return;
            }
            backToApp({ code: pairing.code });
        } catch (err) {
            setError((err as Error).message);
            setBusy(false);
        }
    };

    return (
        <div className="bg-gray-100 dark:bg-gray-900 min-h-screen px-4 flex flex-col items-center justify-center">
            <img
                src={getAssetPath(
                    isDarkMode ? 'wide-logo-light.png' : 'wide-logo-dark.png'
                )}
                alt="tududi"
                className="h-9 w-auto mb-8"
            />
            <div className="w-full max-w-md bg-white dark:bg-gray-800 rounded-xl shadow-sm p-8">
                {!valid ? (
                    <p
                        role="alert"
                        className="text-center text-gray-700 dark:text-gray-200"
                    >
                        {t(
                            'mobileConnect.invalid',
                            'This link is not valid. Start again from the tududi Android app.'
                        )}
                    </p>
                ) : (
                    <>
                        <div className="flex justify-center mb-4">
                            <DevicePhoneMobileIcon className="h-10 w-10 text-blue-500" />
                        </div>
                        <h1 className="text-center text-xl font-semibold text-gray-900 dark:text-white mb-2">
                            {t(
                                'mobileConnect.title',
                                'Connect the tududi Android app?'
                            )}
                        </h1>
                        <div className="bg-gray-50 dark:bg-gray-900/40 rounded-lg p-4 my-6 text-sm text-gray-700 dark:text-gray-300 space-y-2">
                            <p>
                                {t(
                                    'mobileConnect.access',
                                    'The app gets its own API key and can read and change your tasks, as you.'
                                )}
                            </p>
                            <p className="text-gray-500 dark:text-gray-400">
                                {t(
                                    'mobileConnect.revoke',
                                    'You can revoke it at any time under Profile, API Keys.'
                                )}
                            </p>
                        </div>
                        {error && (
                            <p
                                role="alert"
                                className="text-sm text-red-600 dark:text-red-400 mb-4"
                            >
                                {error}
                            </p>
                        )}
                        <div className="flex gap-3">
                            <button
                                type="button"
                                onClick={() =>
                                    backToApp({ error: 'access_denied' })
                                }
                                disabled={busy}
                                className="flex-1 px-4 py-2 rounded-lg bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-200 hover:bg-gray-200 dark:hover:bg-gray-600 disabled:opacity-60"
                            >
                                {t('mobileConnect.cancel', 'Cancel')}
                            </button>
                            <button
                                type="button"
                                onClick={connect}
                                disabled={busy}
                                className="flex-1 px-4 py-2 rounded-lg bg-blue-500 text-white hover:bg-blue-600 disabled:opacity-60"
                            >
                                {t('mobileConnect.connect', 'Connect')}
                            </button>
                        </div>
                    </>
                )}
            </div>
            {reverifyModal}
        </div>
    );
};

export default MobileConnect;
