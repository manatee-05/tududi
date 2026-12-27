import { getApiPath } from '../config/paths';
import { clearBillingStatusCache } from './billingService';
import { invalidateProfileCache } from './profileService';
import { detachPushForLogout } from './pushService';
import { resetSessionState } from './sessionReset';
import { notifySwClearCache } from './swUtils';

// Ends the session and forgets what it loaded. False when the server did not
// end it, in which case the user is still signed in.
export const signOut = async (): Promise<boolean> => {
    invalidateProfileCache();
    clearBillingStatusCache();
    await detachPushForLogout();
    try {
        const response = await fetch(getApiPath('logout'), {
            method: 'GET',
            credentials: 'include',
        });
        if (!response.ok) {
            console.error('Logout failed:', await response.json());
            return false;
        }
        notifySwClearCache();
        resetSessionState();
        return true;
    } catch (error) {
        console.error('Error during logout:', error);
        return false;
    }
};
