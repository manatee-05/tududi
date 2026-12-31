import React from 'react';
import { getApiPath } from '../../config/paths';
import { AccountUser, accountName } from './useAccountMenu';

// The person's photo, or the first letter of their name.
const AccountAvatar: React.FC<{ user: AccountUser; className?: string }> = ({
    user,
    className = 'h-7 w-7 text-xs',
}) =>
    user.avatar_image ? (
        <img
            src={getApiPath(user.avatar_image)}
            alt=""
            className={`${className} shrink-0 rounded-full object-cover`}
        />
    ) : (
        <span
            aria-hidden="true"
            className={`${className} flex shrink-0 items-center justify-center rounded-full bg-blue-600 font-semibold uppercase text-white`}
        >
            {accountName(user).charAt(0)}
        </span>
    );

export default AccountAvatar;
