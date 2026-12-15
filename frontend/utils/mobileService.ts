import { getApiPath, getBasePath } from '../config/paths';
import { getCsrfToken } from './csrfService';
import { readJsonOrThrow } from './mfaService';

export interface MobilePairing {
    code: string;
    expires_at: string;
    server_url?: string;
    pair_url?: string;
    qr_svg?: string;
}

// The address the Android app should use to reach this server: this page's
// origin plus the base path tududi is served under.
export const currentServerUrl = (): string =>
    `${window.location.origin}${getBasePath() || ''}`;

// A one-time code the Android app trades for its own API key. Asks for the
// password or 2FA code again when the sign-in is not recent (reauth_required).
export async function createMobilePairing(
    payload: { server_url?: string; code_challenge?: string } = {}
): Promise<MobilePairing> {
    const response = await fetch(getApiPath('mobile/pairings'), {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'x-csrf-token': await getCsrfToken(),
        },
        credentials: 'include',
        body: JSON.stringify(payload),
    });
    return readJsonOrThrow<MobilePairing>(response);
}

// The only place the in-browser sign-in may send a code back to.
export const ANDROID_REDIRECT_URI = 'tududi://auth';

// Sends the browser straight to an OIDC provider's sign-in (the Android app
// asks for provider=manatee-id), skipping the login page.
export const startProviderSignIn = (slug: string) => {
    window.location.assign(getApiPath(`oidc/auth/${encodeURIComponent(slug)}`));
};
