import React, { useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import Button from './Button';
import Dialog from './Dialog';

interface ConfirmDialogProps {
    // A question that names the action and the thing: "Delete Garden?"
    title: string;
    // What happens and what is lost.
    message: string;
    onConfirm: () => void;
    onCancel: () => void;
    // Verb and object: "Delete Project".
    confirmButtonText?: string;
    // What stays when the person backs out: "Keep Project".
    keepButtonText?: string;
    // Red confirm button. Off for things that destroy nothing.
    destructive?: boolean;
    // High stakes: the person ticks a box first.
    acknowledge?: boolean;
}

// Asks before something permanent, or something other people notice. Anything
// that can be undone should just happen, with Undo in its toast.
const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
    title,
    message,
    onConfirm,
    onCancel,
    confirmButtonText,
    keepButtonText,
    destructive = true,
    acknowledge = false,
}) => {
    const { t } = useTranslation();
    const keepRef = useRef<HTMLButtonElement>(null);
    const hintId = useId();
    const [accepted, setAccepted] = useState(false);
    const [reminded, setReminded] = useState(false);
    const blocked = acknowledge && !accepted;

    return (
        <Dialog
            title={title}
            description={message}
            onClose={onCancel}
            initialFocusRef={keepRef}
            role="alertdialog"
            size="xs"
            sheet
            raised
            footer={
                <>
                    <Button
                        ref={keepRef}
                        variant="secondary"
                        onClick={onCancel}
                        data-testid="confirm-dialog-cancel"
                    >
                        {keepButtonText ?? t('common.keepIt', 'Keep It')}
                    </Button>
                    <Button
                        variant={destructive ? 'danger' : 'primary'}
                        aria-disabled={blocked || undefined}
                        className={blocked ? 'opacity-50' : ''}
                        onClick={() =>
                            blocked ? setReminded(true) : onConfirm()
                        }
                        data-testid="confirm-dialog-confirm"
                    >
                        {confirmButtonText ?? t('common.delete', 'Delete')}
                    </Button>
                </>
            }
        >
            {acknowledge && (
                <div>
                    <label className="flex items-start gap-2 text-gray-900 dark:text-gray-100">
                        <input
                            type="checkbox"
                            checked={accepted}
                            onChange={(event) => {
                                setAccepted(event.target.checked);
                                setReminded(false);
                            }}
                            aria-describedby={reminded ? hintId : undefined}
                            className="mt-0.5 h-4 w-4 shrink-0 accent-blue-600"
                        />
                        {t(
                            'common.understandPermanent',
                            "I understand this can't be undone"
                        )}
                    </label>
                    {reminded && (
                        <p
                            id={hintId}
                            role="alert"
                            className="mt-2 text-red-600 dark:text-red-400"
                        >
                            {t(
                                'common.tickToConfirm',
                                'Tick the box to confirm'
                            )}
                        </p>
                    )}
                </div>
            )}
        </Dialog>
    );
};

export default ConfirmDialog;
