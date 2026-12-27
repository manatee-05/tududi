import { useCallback, useEffect, useState } from 'react';
import { fetchRoles } from '../../utils/rolesService';
import { Capabilities, RoleId, RolesOverview } from '../../entities/Role';

export const useRoles = () => {
    const [overview, setOverview] = useState<RolesOverview | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const load = useCallback(async () => {
        try {
            setOverview(await fetchRoles());
            setError(null);
        } catch (err: any) {
            setError(err?.message || 'Roles could not be loaded.');
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        load();
    }, [load]);

    const defaults = overview
        ? (Object.fromEntries(
              overview.roles.map((role) => [role.id, role.capabilities])
          ) as Partial<Record<RoleId, Capabilities>>)
        : null;

    return { overview, defaults, loading, error };
};
