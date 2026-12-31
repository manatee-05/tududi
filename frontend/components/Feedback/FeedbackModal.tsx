import React, { useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { FORM } from '../../constants/formClasses';
import Button from '../Shared/Button';
import Dialog from '../Shared/Dialog';
import { useToast } from '../Shared/ToastContext';
import { submitFeedback } from '../../utils/feedbackService';

const MAX_LENGTH = 5000;

interface FeedbackModalProps {
    onClose: () => void;
    appVersion?: string;
}

// A plain text box that lands in the admin's Feedback page. The page the
// sender is on and the app version go along with it, since "it doesn't
// work" is a lot easier to act on when you know where.
const FeedbackModal: React.FC<FeedbackModalProps> = ({
    onClose,
    appVersion,
}) => {
    const { t } = useTranslation();
    const location = useLocation();
    const { showSuccessToast, showErrorToast } = useToast();
    const [message, setMessage] = useState('');
    const [sending, setSending] = useState(false);
    const textareaRef = useRef<HTMLTextAreaElement>(null);

    const trimmed = message.trim();

    const send = async () => {
        if (!trimmed || sending) return;
        setSending(true);
        try {
            await submitFeedback({
                message: trimmed,
                page_url: `${location.pathname}${location.search}`,
                app_version: appVersion,
            });
            setMessage('');
            showSuccessToast(t('feedback.sent', 'Feedback sent'));
            onClose();
        } catch (err: any) {
            showErrorToast(
                err.message ||
                    t(
                        'feedback.failed',
                        "Couldn't send your feedback. Try again."
                    )
            );
        } finally {
            setSending(false);
        }
    };

    return (
        <Dialog
            title={t('feedback.title', 'Send Feedback')}
            description={t(
                'feedback.contextNote',
                'The page you are on and the app version are sent with your message.'
            )}
            onClose={onClose}
            size="lg"
            showClose
            initialFocusRef={textareaRef}
            testId="feedback-modal"
            onSubmit={(e) => {
                e.preventDefault();
                send();
            }}
            footer={
                <>
                    <Button variant="secondary" onClick={onClose}>
                        {t('common.cancel', 'Cancel')}
                    </Button>
                    <Button
                        type="submit"
                        disabled={!trimmed || sending}
                        data-testid="feedback-submit"
                    >
                        {sending
                            ? t('feedback.sending', 'Sending…')
                            : t('feedback.send', 'Send Feedback')}
                    </Button>
                </>
            }
        >
            <textarea
                ref={textareaRef}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                onKeyDown={(e) => {
                    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
                        e.preventDefault();
                        send();
                    }
                }}
                maxLength={MAX_LENGTH}
                rows={9}
                aria-label={t('feedback.message', 'Message')}
                placeholder={t(
                    'feedback.placeholder',
                    'What happened, or what would you change?'
                )}
                className={`${FORM.textarea} mt-1 min-h-[200px] w-full resize-y`}
                data-testid="feedback-message"
            />
        </Dialog>
    );
};

export default FeedbackModal;
