import { getApiPath } from '../config/paths';
import { getPostHeadersWithCsrf, handleAuthResponse } from './authUtils';

export interface AdminOidcProvider {
    slug: string;
    name: string;
    issuer: string;
    clientId: string;
    scope?: string;
    autoProvision: boolean;
    adminEmailDomains: string[];
    requireVerifiedEmail?: boolean;
    client_secret_set: boolean;
    client_secret_last4: string | null;
}

export interface AdminOidcConfig {
    source: 'db' | 'env';
    enabled: boolean;
    providers: AdminOidcProvider[];
    // The address a provider sends people back to, without its slug.
    callback_base?: string;
    password_enabled?: boolean;
}

// A provider sent to the PUT endpoint. clientSecret is omitted to mean
// "keep whatever secret is already stored for this slug" -- only send it to
// set or replace one (see backend/modules/oidc/configService.js).
export interface AdminOidcProviderInput {
    slug: string;
    name: string;
    issuer: string;
    clientId: string;
    clientSecret?: string;
    scope?: string;
    autoProvision: boolean;
    requireVerifiedEmail?: boolean;
    adminEmailDomains: string[];
}

export const fetchAdminOidcConfig = async (): Promise<AdminOidcConfig> => {
    const response = await fetch(getApiPath('admin/oidc-config'), {
        method: 'GET',
        credentials: 'include',
    });
    await handleAuthResponse(
        response,
        'Single sign-on settings could not be loaded.'
    );
    return response.json();
};

export const saveAdminOidcConfig = async (payload: {
    enabled: boolean;
    providers: AdminOidcProviderInput[];
}): Promise<AdminOidcConfig> => {
    const response = await fetch(getApiPath('admin/oidc-config'), {
        method: 'PUT',
        credentials: 'include',
        headers: await getPostHeadersWithCsrf(),
        body: JSON.stringify(payload),
    });
    await handleAuthResponse(
        response,
        'Single sign-on settings were not saved.'
    );
    return response.json();
};

// Asks the server whether a provider answers at this issuer URL.
export const testOidcIssuer = async (
    issuer: string
): Promise<{
    ok: boolean;
    issuer: string | null;
    reason: 'incomplete' | 'unreachable' | null;
}> => {
    const response = await fetch(getApiPath('admin/oidc-config/test'), {
        method: 'POST',
        credentials: 'include',
        headers: await getPostHeadersWithCsrf(),
        body: JSON.stringify({ issuer }),
    });
    await handleAuthResponse(response, 'The provider was not tested.');
    return response.json();
};
