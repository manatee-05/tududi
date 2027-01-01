import { getApiPath } from '../config/paths';
import { errorText } from './errorText';
import { fetchWithCsrf } from './csrfService';

const post = (path: string, token: string) =>
    fetchWithCsrf(getApiPath(path), {
        method: 'POST',
        credentials: 'include',
        headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
        },
        // In the body, not the URL, so it stays out of access logs.
        body: JSON.stringify({ token }),
    });

// Whose invitation a link is, or null when it does not work any more.
export const peekInvitation = async (
    token: string
): Promise<{ email: string } | null> => {
    const response = await post('invitation/peek', token);
    if (response.status === 404) return null;
    if (!response.ok) {
        throw new Error(errorText("Couldn't check the invitation."));
    }
    return response.json();
};

// Starts joining through a provider and gives the address to continue at, or
// null when the invitation stopped working in the meantime.
export const startInvitationSignIn = async (
    slug: string,
    token: string
): Promise<string | null> => {
    const response = await post(
        `oidc/invite/${encodeURIComponent(slug)}`,
        token
    );
    if (response.status === 404) return null;
    if (!response.ok) {
        throw new Error(errorText("Couldn't start signing in."));
    }
    return (await response.json()).redirectUrl;
};
