import { useStore } from '../store/useStore';
import { updateUiSettings } from './profileService';

export type AreaTab = 'projects' | 'goals' | 'tasks' | 'timeline';

export const AREA_TABS: AreaTab[] = ['projects', 'goals', 'tasks', 'timeline'];

// The saved order of the tabs on area pages, one for all areas. Names that
// are not tabs are dropped, and tabs the order does not name follow in the
// default order, so every tab always shows exactly once.
export const sanitizeAreaTabOrder = (raw: unknown): AreaTab[] => {
    const saved = Array.isArray(raw)
        ? raw.filter((tab): tab is AreaTab => AREA_TABS.includes(tab))
        : [];
    return [...new Set([...saved, ...AREA_TABS])];
};

// Shows the new order at once and saves it to the account. If saving fails
// the old order comes back and the error goes to the caller.
export const saveAreaTabOrder = async (order: AreaTab[]): Promise<void> => {
    const { areaTabOrder: previous, setAreaTabOrder } =
        useStore.getState().userSettingsStore;
    setAreaTabOrder(order);
    try {
        await updateUiSettings({ area: { tab_order: order } });
    } catch (error) {
        // A newer drag may have replaced this order in the meantime
        if (useStore.getState().userSettingsStore.areaTabOrder === order) {
            setAreaTabOrder(previous);
        }
        throw error;
    }
};
