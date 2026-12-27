import React, { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import Button from './Button';
import Dialog from './Dialog';

interface DiscardChangesDialogProps {
    onDiscard: () => void;
    onCancel: () => void;
}

const DiscardChangesDialog: React.FC<DiscardChangesDialogProps> = ({
    onDiscard,
    onCancel,
}) => {
    const { t } = useTranslation();
    const cancelRef = useRef<HTMLButtonElement>(null);

    return (
        <Dialog
            title={t('common.discardChanges', 'Discard Your Changes?')}
            description={t(
                'common.discardChangesMessage',
                'Your changes have not been saved.'
            )}
            onClose={onCancel}
            initialFocusRef={cancelRef}
            role="alertdialog"
            size="xs"
            sheet
            raised
            footer={
                <>
                    <Button
                        ref={cancelRef}
                        variant="secondary"
                        onClick={onCancel}
                        data-testid="discard-dialog-cancel"
                    >
                        {t('common.no', 'Keep Editing')}
                    </Button>
                    <Button
                        variant="danger"
                        onClick={onDiscard}
                        data-testid="discard-dialog-confirm"
                    >
                        {t('common.yesDiscard', 'Discard Changes')}
                    </Button>
                </>
            }
        />
    );
};

export default DiscardChangesDialog;
