import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { DevicePhoneMobileIcon } from '@heroicons/react/24/outline';
import { useReverify } from '../../Auth/useReverify';
import {
    MobilePairing,
    createMobilePairing,
    currentServerUrl,
} from '../../../utils/mobileService';

interface AndroidAppTabProps {
    isActive: boolean;
}

// Pairs the tududi Android app by QR code: the phone scans it, trades the
// one-time code for its own API key, and is signed in. Works for every kind
// of account, SSO included.
const AndroidAppTab: React.FC<AndroidAppTabProps> = ({ isActive }) => {
    const { t } = useTranslation();
    const { runWithReverify, reverifyModal } = useReverify();
    const [pairing, setPairing] = useState<MobilePairing | null>(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [now, setNow] = useState(Date.now());

    useEffect(() => {
        if (!pairing) return;
        const timer = window.setInterval(() => setNow(Date.now()), 1000);
        return () => window.clearInterval(timer);
    }, [pairing]);

    useEffect(() => {
        if (!isActive) setPairing(null);
    }, [isActive]);

    const showCode = async () => {
        setBusy(true);
        setError(null);
        try {
            const result = await runWithReverify(() =>
                createMobilePairing({ server_url: currentServerUrl() })
            );
            if (result) {
                setPairing(result);
                setNow(Date.now());
            }
        } catch (err) {
            setError((err as Error).message);
        } finally {
            setBusy(false);
        }
    };

    if (!isActive) return null;

    const secondsLeft = pairing
        ? Math.max(
              0,
              Math.round((new Date(pairing.expires_at).getTime() - now) / 1000)
          )
        : 0;
    const expired = pairing !== null && secondsLeft === 0;

    return (
        <div>
            <h3 className="text-xl font-semibold text-gray-900 dark:text-white mb-6 flex items-center">
                <DevicePhoneMobileIcon className="w-6 h-6 mr-3 text-blue-500" />
                {t('profile.androidApp.title', 'Android app')}
            </h3>
            <p className="text-sm text-gray-600 dark:text-gray-300 mb-6">
                {t(
                    'profile.androidApp.description',
                    'Sign in to the tududi Android app by scanning a QR code. In the app, choose "Scan QR code", or scan it with your phone camera. The code works once and expires after 5 minutes.'
                )}
            </p>

            {error && (
                <p
                    role="alert"
                    className="text-sm text-red-600 dark:text-red-400 mb-4"
                >
                    {error}
                </p>
            )}

            {pairing?.qr_svg && !expired ? (
                <div className="flex flex-col items-start gap-3">
                    <img
                        src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(pairing.qr_svg)}`}
                        alt={t(
                            'profile.androidApp.qrAlt',
                            'QR code for signing in to the Android app'
                        )}
                        className="w-56 h-56 bg-white p-2 rounded"
                        data-testid="android-pair-qr"
                    />
                    <p className="text-sm text-gray-600 dark:text-gray-400">
                        {t(
                            'profile.androidApp.expiresIn',
                            'Expires in {{minutes}}:{{seconds}}',
                            {
                                minutes: Math.floor(secondsLeft / 60),
                                seconds: String(secondsLeft % 60).padStart(
                                    2,
                                    '0'
                                ),
                            }
                        )}
                    </p>
                    <p className="text-xs text-gray-500 dark:text-gray-400 break-all">
                        {t('profile.androidApp.server', 'Server: {{url}}', {
                            url: pairing.server_url,
                        })}
                    </p>
                </div>
            ) : (
                <button
                    type="button"
                    onClick={showCode}
                    disabled={busy}
                    className="px-4 py-2 rounded-lg bg-blue-500 text-white hover:bg-blue-600 disabled:opacity-60"
                >
                    {expired
                        ? t('profile.androidApp.newCode', 'Show a new code')
                        : t('profile.androidApp.showCode', 'Show QR code')}
                </button>
            )}

            <p className="text-sm text-gray-500 dark:text-gray-400 mt-6">
                {t(
                    'profile.androidApp.revoke',
                    'Each phone you pair gets its own API key, named "Android app". Revoke it under API Keys to sign that phone out.'
                )}
            </p>
            {reverifyModal}
        </div>
    );
};

export default AndroidAppTab;
