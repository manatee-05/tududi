import React from 'react';
import Notice, { NOTICE_ACTION } from '../Shared/Notice';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { TrialLockedFeature, useTrialLock } from '../../hooks/useTrialStatus';

interface TrialLockNoticeProps {
    feature: TrialLockedFeature;
    className?: string;
}

// Shown in place of something the free trial leaves out, so the visitor
// learns it before clicking rather than from a refused request. Renders
// nothing outside the trial.
const TrialLockNotice: React.FC<TrialLockNoticeProps> = ({
    feature,
    className = '',
}) => {
    const { t } = useTranslation();
    const locked = useTrialLock(feature);
    if (!locked) return null;

    const message =
        feature === 'ai'
            ? t(
                  'subscription.trialLock.ai',
                  'The AI assistant is not part of the free trial. Subscribe to turn it on.'
              )
            : feature === 'public_notes'
              ? t(
                    'subscription.trialLock.publicNotes',
                    'Public note links are not part of the free trial. Subscribe to share notes with anyone.'
                )
              : feature === 'webhooks'
                ? t(
                      'subscription.trialLock.webhooks',
                      'Webhooks are not part of the free trial. Subscribe to send events to your own services.'
                  )
                : t(
                      'subscription.trialLock.members',
                      'Adding members is not part of the free trial. Subscribe to add family members or teammates.'
                  );

    return (
        <Notice
            severity="info"
            className={className}
            data-testid={`trial-lock-${feature}`}
            action={
                <Link
                    to={`/subscription/new?feature=${feature}`}
                    className={NOTICE_ACTION}
                >
                    {t('subscription.subscribe', 'Subscribe')}
                </Link>
            }
        >
            {message}
        </Notice>
    );
};

export default TrialLockNotice;
