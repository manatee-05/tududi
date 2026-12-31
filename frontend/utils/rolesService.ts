import { getApiPath } from '../config/paths';
import { handleAuthResponse } from './authUtils';
import { RolesOverview } from '../entities/Role';

export const fetchRoles = async (): Promise<RolesOverview> => {
    const response = await fetch(getApiPath('admin/roles'), {
        credentials: 'include',
        headers: { Accept: 'application/json' },
    });
    await handleAuthResponse(response, "Couldn't load roles. Try again.");
    const data = await response.json();
    if (!data || !Array.isArray(data.roles)) {
        throw new Error("Couldn't load roles. Try again.");
    }
    return data;
};
