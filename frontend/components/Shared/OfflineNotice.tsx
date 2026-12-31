import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import Notice from './Notice';
import { useToast } from './ToastContext';

// On every page while the device has no connection. The service worker keeps
// pages readable and sends changes once the connection is back.
const OfflineNotice: React.FC<{ className?: string }> = ({ className }) => {
    const { t } = useTranslation();
    const { showSuccessToast } = useToast();
    const [online, setOnline] = useState(() => navigator.onLine !== false);
    const wasOffline = useRef(!online);

    useEffect(() => {
        const update = () => setOnline(navigator.onLine !== false);
        window.addEventListener('online', update);
        window.addEventListener('offline', update);
        return () => {
            window.removeEventListener('online', update);
            window.removeEventListener('offline', update);
        };
    }, []);

    useEffect(() => {
        if (online && wasOffline.current) {
            showSuccessToast(t('offline.back', 'Back online'));
        }
        wasOffline.current = !online;
    }, [online, showSuccessToast, t]);

    if (online) return null;
    return (
        <Notice
            severity="warning"
            className={className}
            data-testid="offline-notice"
        >
            {t(
                'offline.notice',
                'You are offline. You can read what was loaded before.'
            )}
        </Notice>
    );
};

export default OfflineNotice;
