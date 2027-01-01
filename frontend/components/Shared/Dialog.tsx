import React, { useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { XMarkIcon } from '@heroicons/react/24/outline';

const WIDTHS = {
    xs: 'max-w-[420px]',
    sm: 'max-w-md',
    md: 'max-w-lg',
    lg: 'max-w-2xl',
};

const FOCUSABLE =
    'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

interface DialogProps {
    title: React.ReactNode;
    description?: React.ReactNode;
    // Called for Escape, the backdrop and the close button. Leave it out of
    // a dialog that is busy by passing `locked`.
    onClose: () => void;
    children?: React.ReactNode;
    footer?: React.ReactNode;
    size?: keyof typeof WIDTHS;
    showClose?: boolean;
    locked?: boolean;
    // The element to focus first. Defaults to the first field, then the
    // first button.
    initialFocusRef?: React.RefObject<HTMLElement>;
    // Makes the dialog a form, so Enter submits it.
    onSubmit?: (event: React.FormEvent) => void;
    // Stacks above a side panel or another dialog.
    raised?: boolean;
    // Slides up from the bottom edge at phone width.
    sheet?: boolean;
    role?: 'dialog' | 'alertdialog';
    testId?: string;
    backdropTestId?: string;
}

// The one popup. It traps focus while open, returns it on close, and closes
// on Escape or a click outside.
const Dialog: React.FC<DialogProps> = ({
    title,
    description,
    onClose,
    children,
    footer,
    size = 'md',
    showClose = false,
    locked = false,
    initialFocusRef,
    onSubmit,
    raised = false,
    sheet = false,
    role = 'dialog',
    testId,
    backdropTestId,
}) => {
    const { t } = useTranslation();
    const id = useId();
    const boxRef = useRef<HTMLDivElement>(null);
    const onCloseRef = useRef(onClose);
    const lockedRef = useRef(locked);
    onCloseRef.current = onClose;
    lockedRef.current = locked;

    const requestClose = () => {
        if (!lockedRef.current) onCloseRef.current();
    };

    useEffect(() => {
        const previous = document.activeElement as HTMLElement | null;
        const box = boxRef.current;
        if (!box?.contains(document.activeElement)) {
            const target =
                initialFocusRef?.current ??
                box?.querySelector<HTMLElement>(
                    'input:not([type="hidden"]):not([disabled]), textarea, select'
                ) ??
                box?.querySelector<HTMLElement>(FOCUSABLE);
            target?.focus();
        }

        const onKeyDown = (event: KeyboardEvent) => {
            // Only the topmost dialog answers the keyboard.
            const open = document.querySelectorAll('[data-dialog]');
            if (open[open.length - 1] !== boxRef.current) return;
            if (event.key === 'Escape') {
                event.preventDefault();
                event.stopPropagation();
                requestClose();
                return;
            }
            if (event.key !== 'Tab') return;
            const items = Array.from(
                boxRef.current?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? []
            );
            if (items.length === 0) return;
            const first = items[0];
            const last = items[items.length - 1];
            const inside = boxRef.current?.contains(document.activeElement);
            if (
                event.shiftKey &&
                (document.activeElement === first || !inside)
            ) {
                event.preventDefault();
                last.focus();
            } else if (
                !event.shiftKey &&
                (document.activeElement === last || !inside)
            ) {
                event.preventDefault();
                first.focus();
            }
        };
        document.addEventListener('keydown', onKeyDown, true);
        return () => {
            document.removeEventListener('keydown', onKeyDown, true);
            previous?.focus?.();
        };
    }, []);

    const body = (
        <>
            {children && (
                <div className="min-h-0 flex-1 overflow-y-auto px-6 pb-6 text-sm text-gray-700 dark:text-gray-300">
                    {children}
                </div>
            )}
            {footer && (
                <div
                    className={`flex flex-shrink-0 flex-wrap items-center justify-end gap-2 px-6 pb-6 ${
                        sheet
                            ? 'max-phone:flex-col-reverse max-phone:flex-nowrap max-phone:items-stretch max-phone:pb-[calc(1.5rem+env(safe-area-inset-bottom))] max-phone:[&>button]:min-h-11'
                            : ''
                    }`}
                >
                    {footer}
                </div>
            )}
        </>
    );

    return createPortal(
        <div
            className={`fixed inset-0 flex items-center justify-center bg-black/50 p-4 animate-fade-in ${
                sheet ? 'max-phone:items-end max-phone:p-0' : ''
            } ${raised ? 'z-[70]' : 'z-[60]'}`}
            // React events bubble through portals, so a click in here would
            // otherwise reach the row or card that opened the dialog.
            onClick={(event) => {
                event.stopPropagation();
                if (event.target === event.currentTarget) requestClose();
            }}
            data-testid={backdropTestId}
        >
            <div
                ref={boxRef}
                role={role}
                aria-modal="true"
                aria-labelledby={`${id}-title`}
                aria-describedby={description ? `${id}-description` : undefined}
                data-dialog
                data-testid={testId}
                className={`flex max-h-full w-full flex-col rounded-nav bg-white shadow-xl animate-dialog-in dark:bg-gray-900 dark:ring-1 dark:ring-white/10 ${WIDTHS[size]} ${
                    sheet
                        ? 'max-phone:max-w-none max-phone:rounded-b-none max-phone:animate-sheet-in'
                        : ''
                }`}
            >
                {sheet && (
                    <div
                        aria-hidden="true"
                        className="mx-auto mt-2 h-1 w-9 shrink-0 rounded-full bg-gray-300 dark:bg-gray-600 phone:hidden"
                    />
                )}
                <div className="flex flex-shrink-0 items-start justify-between gap-4 px-6 pb-4 pt-6">
                    <div className="min-w-0">
                        <h2
                            id={`${id}-title`}
                            className="break-words text-lg font-semibold text-gray-900 dark:text-gray-100"
                        >
                            {title}
                        </h2>
                        {description && (
                            <p
                                id={`${id}-description`}
                                className="mt-2 text-sm text-gray-600 dark:text-gray-300"
                            >
                                {description}
                            </p>
                        )}
                    </div>
                    {showClose && (
                        <button
                            type="button"
                            onClick={requestClose}
                            aria-label={t('common.close', 'Close')}
                            className="hit-area -mr-1.5 -mt-1 flex-shrink-0 rounded-md p-1.5 text-gray-500 hover:bg-gray-100 hover:text-gray-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:text-gray-400 dark:hover:bg-gray-700 dark:hover:text-gray-200"
                        >
                            <XMarkIcon className="h-5 w-5" />
                        </button>
                    )}
                </div>
                {onSubmit ? (
                    <form
                        onSubmit={(event) => {
                            event.stopPropagation();
                            onSubmit(event);
                        }}
                        className="flex min-h-0 flex-1 flex-col"
                    >
                        {body}
                    </form>
                ) : (
                    body
                )}
            </div>
        </div>,
        document.body
    );
};

export default Dialog;
