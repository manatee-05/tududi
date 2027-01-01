import { getApiPath } from '../config/paths';
import { fetchWithCsrf } from './csrfService';
import { handleAuthResponse } from './authUtils';
import { Capabilities, RoleId } from '../entities/Role';

export type AccountStatus = 'active' | 'invited' | 'no_sign_in';

export interface AdminUser {
    id: number;
    email: string | null;
    name?: string | null;
    surname?: string | null;
    created_at: string;
    email_verified?: boolean;
    account_status?: AccountStatus;
    role: RoleId;
    capabilities?: Capabilities;
    // tududi Cloud: the person who pays for the account. Always an admin of it.
    is_account_owner?: boolean;
    mfa_enabled?: boolean;
    suspended_at?: string | null;
    last_sign_in_at?: string | null;
    has_password?: boolean;
    has_sso?: boolean;
    // Only in the answer to creating an account.
    invited?: boolean;
    verification_requested?: boolean;
    email_sent?: boolean;
}

export interface AdminUserInput {
    email?: string;
    name?: string;
    surname?: string;
    role?: RoleId;
    password?: string;
    person_uid?: string;
    require_verification?: boolean;
}

export interface ActivityPerson {
    id: number;
    label: string;
    email: string | null;
}

export interface ActivityEvent {
    id: number;
    type: string;
    method: string | null;
    provider: string | null;
    at: string;
    ip: string | null;
    user_agent: string | null;
    user: ActivityPerson | null;
    actor: ActivityPerson | null;
    details: {
        email: string | null;
        label: string | null;
        fields: string[] | null;
        role: RoleId | null;
        name: string | null;
        action?: string | null;
        enabled: boolean | null;
    };
}

export type ActivityCategory = 'sign_ins' | 'failed' | 'admin' | 'security';

export interface UserAccess {
    user_id: number;
    suspended_at: string | null;
    has_password: boolean;
    last_sign_in_at: string | null;
    sessions: number;
    api_keys: {
        id: number;
        name: string;
        token_prefix: string;
        created_at: string;
        last_used_at: string | null;
        expires_at: string | null;
    }[];
    apps: {
        uid: string;
        client_name: string | null;
        redirect_host?: string | null;
        created_at?: string;
        last_used_at?: string | null;
    }[];
    identities: {
        id: number;
        provider: string;
        email: string | null;
        last_login_at: string | null;
    }[];
    recent: ActivityEvent[];
}

export interface StorageInfo {
    path: string;
    writable: boolean;
    free_bytes: number | null;
    total_bytes: number | null;
}

export interface EmailSettings {
    enabled: boolean;
    configured: boolean;
    host: string | null;
    port: number | null;
    secure: boolean;
    signs_in: boolean;
    from: string | null;
}

export interface EmailStatus extends EmailSettings {
    failures: {
        id: number;
        user_id: number;
        email: string;
        recipient: string;
        subject: string;
        error: string | null;
        at: string;
    }[];
}

export interface AttentionItem {
    key: string;
    severity: 'error' | 'warning' | 'info';
    count?: number;
    path?: string;
    free_bytes?: number;
}

export interface SystemInfo {
    version: string;
    node: string;
    environment: string;
    uptime_seconds: number;
    address: string;
    scheduler_enabled: boolean;
    encryption_key: boolean;
    hosted: boolean;
    database: {
        status: string;
        latency_ms: number | null;
        pending_migrations: string[] | null;
        size_bytes: number | null;
        version: string | null;
    };
    storage: { uploads: StorageInfo; backups: StorageInfo };
    email: EmailSettings;
    sign_in: {
        registration_enabled: boolean;
        password_enabled: boolean;
        sso_enabled: boolean;
        sso_providers: string[];
    };
}

export interface SystemStatus {
    system: SystemInfo;
    attention: AttentionItem[];
}

const get = async <T>(path: string, failed: string): Promise<T> => {
    const response = await fetch(getApiPath(path), {
        credentials: 'include',
        headers: { Accept: 'application/json' },
    });
    await handleAuthResponse(response, failed);
    return response.json();
};

const send = async <T = void>(
    method: 'POST' | 'PUT' | 'DELETE',
    path: string,
    failed: string,
    body?: unknown
): Promise<T> => {
    const response = await fetchWithCsrf(getApiPath(path), {
        method,
        credentials: 'include',
        headers: {
            Accept: 'application/json',
            ...(body ? { 'Content-Type': 'application/json' } : {}),
        },
        ...(body ? { body: JSON.stringify(body) } : {}),
    });
    await handleAuthResponse(response, failed);
    return (response.status === 204 ? undefined : response.json()) as T;
};

export const fetchAdminUsers = () =>
    get<AdminUser[]>('admin/users', 'Users could not be loaded.');

export const createAdminUser = (input: AdminUserInput) =>
    send<AdminUser>(
        'POST',
        'admin/users',
        'The account was not created.',
        input
    );

export const updateAdminUser = (id: number, input: AdminUserInput) =>
    send<AdminUser>(
        'PUT',
        `admin/users/${id}`,
        'The changes were not saved.',
        input
    );

export const deleteAdminUser = (id: number) =>
    send('DELETE', `admin/users/${id}`, 'The account was not deleted.');

export const resetUserMfa = (id: number) =>
    send(
        'POST',
        `admin/users/${id}/mfa/reset`,
        'Two-factor sign-in was not reset.'
    );

export const fetchUserAccess = (id: number) =>
    get<UserAccess>(
        `admin/users/${id}/access`,
        'Sign-in details could not be loaded.'
    );

export const suspendUser = (id: number) =>
    send<{ suspended_at: string }>(
        'POST',
        `admin/users/${id}/suspend`,
        'The account was not suspended.'
    );

export const reactivateUser = (id: number) =>
    send<{ suspended_at: null }>(
        'POST',
        `admin/users/${id}/reactivate`,
        'The account was not reactivated.'
    );

export const signOutUser = (id: number) =>
    send<{ signed_out: number }>(
        'POST',
        `admin/users/${id}/sign-out`,
        'The account was not signed out.'
    );

export const revokeUserKey = (id: number, keyId: number) =>
    send(
        'DELETE',
        `admin/users/${id}/api-keys/${keyId}`,
        'The API key was not revoked.'
    );

export const disconnectUserApp = (id: number, uid: string) =>
    send(
        'DELETE',
        `admin/users/${id}/apps/${encodeURIComponent(uid)}`,
        'The app was not disconnected.'
    );

export const fetchActivity = (
    query: {
        category?: ActivityCategory | '';
        userId?: number | null;
        before?: number | null;
        limit?: number;
    } = {}
) => {
    const params = new URLSearchParams();
    if (query.category) params.set('category', query.category);
    if (query.userId) params.set('user_id', String(query.userId));
    if (query.before) params.set('before', String(query.before));
    if (query.limit) params.set('limit', String(query.limit));
    return get<{ events: ActivityEvent[]; next_before: number | null }>(
        `admin/activity?${params}`,
        'Activity could not be loaded.'
    );
};

export const fetchSystemStatus = () =>
    get<SystemStatus>('admin/status', 'The server status could not be loaded.');

export const fetchEmailStatus = () =>
    get<EmailStatus>('admin/email', 'Email settings could not be loaded.');

export const sendTestEmail = () =>
    send<{ sent: boolean; to: string; error: string | null }>(
        'POST',
        'admin/email/test',
        'The test email was not sent.'
    );

export const setRegistrationEnabled = (enabled: boolean) =>
    send<{ enabled: boolean }>(
        'POST',
        'admin/toggle-registration',
        'Registration was not changed.',
        { enabled }
    );
