import React, { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import Button from './Button';
import Dialog from './Dialog';

interface ConfirmDialogProps {
    title: string;
    message: string;
    onConfirm: () => void;
    onCancel: () => void;
    confirmButtonText?: string;
}

const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
    title,
    message,
    onConfirm,
    onCancel,
    confirmButtonText,
}) => {
    const { t } = useTranslation();
    const cancelRef = useRef<HTMLButtonElement>(null);

    return (
        <Dialog
            title={title}
            description={message}
            onClose={onCancel}
            initialFocusRef={cancelRef}
            raised
            footer={
                <>
                    <Button
                        ref={cancelRef}
                        variant="secondary"
                        onClick={onCancel}
                        data-testid="confirm-dialog-cancel"
                    >
                        {t('common.cancel', 'Cancel')}
                    </Button>
                    <Button
                        variant="danger"
                        onClick={onConfirm}
                        data-testid="confirm-dialog-confirm"
                    >
                        {confirmButtonText ?? t('common.delete', 'Delete')}
                    </Button>
                </>
            }
        />
    );
};

export default ConfirmDialog;
