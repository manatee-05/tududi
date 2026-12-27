import React from 'react';
import { useTranslation } from 'react-i18next';
import AccountAvatar from './AccountAvatar';
import { AccountProps, accountName, useAccountMenu } from './useAccountMenu';

// The Account tab on phones: what the account menu holds on wide screens.
const AccountPage: React.FC<AccountProps> = (props) => {
    const { t } = useTranslation();
    const { links, dialogs } = useAccountMenu(props);
    const name = accountName(props.currentUser);
    return (
        <div className="mx-auto max-w-xl px-4 pb-6">
            <h1 className="mb-4 font-heading text-2xl font-medium">
                {t('navigation.account', 'Account')}
            </h1>
            <div className="mb-3 flex items-center gap-3 rounded-nav bg-white p-4 dark:bg-gray-900">
                <AccountAvatar
                    user={props.currentUser}
                    className="h-12 w-12 text-lg"
                />
                <div className="min-w-0">
                    <p className="truncate font-medium">{name}</p>
                    {name !== props.currentUser.email && (
                        <p className="truncate text-sm text-gray-500 dark:text-gray-400">
                            {props.currentUser.email}
                        </p>
                    )}
                </div>
            </div>
            <div className="rounded-nav bg-white p-1 dark:bg-gray-900">
                {links}
            </div>
            {dialogs}
        </div>
    );
};

export default AccountPage;
