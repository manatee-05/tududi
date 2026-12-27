import React from 'react';
import { useTranslation } from 'react-i18next';
import ConfirmDialog from './ConfirmDialog';

interface SignOutDialogProps {
    onConfirm: () => void;
    onCancel: () => void;
}

// Signing out always asks, everywhere it is offered.
const SignOutDialog: React.FC<SignOutDialogProps> = ({
    onConfirm,
    onCancel,
}) => {
    const { t } = useTranslation();
    return (
        <ConfirmDialog
            title={t('auth.signOutTitle', 'Sign Out?')}
            message={t(
                'auth.signOutMessage',
                'You will need to sign in again to use Tasks on this device.'
            )}
            confirmButtonText={t('auth.signOut', 'Sign Out')}
            keepButtonText={t('auth.stay', 'Stay')}
            destructive={false}
            onConfirm={onConfirm}
            onCancel={onCancel}
        />
    );
};

export default SignOutDialog;
