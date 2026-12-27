import { TFunction } from 'i18next';
import { AdminUser } from '../../utils/adminService';

export type UserState =
    'suspended' | 'invited' | 'no_sign_in' | 'unverified' | 'active';

// The one thing about an account an admin needs to see first.
export const stateOf = (user: AdminUser): UserState => {
    if (user.suspended_at) return 'suspended';
    if (user.account_status === 'invited') return 'invited';
    if (user.account_status === 'no_sign_in') return 'no_sign_in';
    if (user.email && user.email_verified === false) return 'unverified';
    return 'active';
};

export const stateLabel = (t: TFunction, state: UserState): string =>
    ({
        suspended: t('adminArea.state.suspended', 'Suspended'),
        invited: t('adminArea.state.invited', 'Invited'),
        no_sign_in: t('adminArea.state.noSignIn', 'No email'),
        unverified: t('adminArea.state.unverified', 'Email not verified'),
        active: t('adminArea.state.active', 'Active'),
    })[state];

export const stateColor = (state: UserState): string =>
    state === 'suspended'
        ? 'font-medium text-red-700 dark:text-red-400'
        : state === 'active'
          ? 'text-gray-600 dark:text-gray-400'
          : 'text-amber-700 dark:text-amber-400';
