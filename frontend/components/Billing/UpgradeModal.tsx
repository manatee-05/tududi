import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { buttonClass } from '../../constants/formClasses';
import Button from '../Shared/Button';
import Dialog from '../Shared/Dialog';
import {
    PLAN_LIMIT_EVENT,
    PlanLimitDetail,
    subscriptionPathFor,
} from '../../utils/planLimits';

// Where a comped account asks for more seats.
const CONTACT_EMAIL = 'info@tududi.com';

// Listens for 402 responses surfaced by the API wrappers and explains which
// plan limit was hit. Mounted once in the layout; invisible until needed.
const UpgradeModal: React.FC = () => {
    const { t } = useTranslation();
    const navigate = useNavigate();
    const [detail, setDetail] = useState<PlanLimitDetail | null>(null);

    useEffect(() => {
        const handler = (event: Event) => {
            const next = (event as CustomEvent<PlanLimitDetail>).detail;
            const path = subscriptionPathFor(next);
            if (path) {
                navigate(path);
                return;
            }
            setDetail(next);
        };
        window.addEventListener(PLAN_LIMIT_EVENT, handler);
        return () => window.removeEventListener(PLAN_LIMIT_EVENT, handler);
    }, [navigate]);

    if (!detail) return null;

    const { code, details } = detail;
    // A comped (override) plan isn't sold through checkout, so seats are
    // added by asking us rather than from the plans page.
    const contactForSeats =
        code === 'PLAN_LIMIT_REACHED' &&
        details?.resource === 'member' &&
        details?.reason === 'override';
    const resourceLabel = (resource?: string) => {
        switch (resource) {
            case 'task':
                return t('billing.resource.task', 'active tasks');
            case 'project':
                return t('billing.resource.project', 'projects');
            case 'note':
                return t('billing.resource.note', 'notes');
            case 'storage':
                return t('billing.resource.storage', 'attachment storage');
            case 'ai_requests':
                return t('billing.resource.ai', 'AI requests this month');
            case 'member':
                return t('billing.resource.member', 'members');
            default:
                return resource || '';
        }
    };
    const featureLabel = (feature?: string) => {
        switch (feature) {
            case 'ai':
                return t('billing.feature.ai', 'the AI assistant');
            case 'mcp':
                return t('billing.feature.mcp', 'MCP integration');
            case 'caldav':
                return t('billing.feature.caldav', 'CalDAV sync');
            case 'telegram':
                return t('billing.feature.telegram', 'the Telegram bot');
            case 'backups_import':
                return t('billing.feature.backups_import', 'backup import');
            case 'attachments':
                return t('billing.feature.attachments', 'attachments');
            case 'public_notes':
                return t('billing.feature.public_notes', 'public notes');
            case 'members':
                return t('billing.feature.members', 'adding members');
            default:
                return feature || '';
        }
    };

    // Members are seats: the plan holds the owner plus `limit` others.
    const memberMessage = () =>
        contactForSeats
            ? t('billing.seatsFullContact', {
                  defaultValue:
                      'All {{seats}} seats of your plan are in use. Contact us to add more people.',
                  seats: (details?.limit || 0) + 1,
              })
            : details?.limit === 0
              ? t(
                    'billing.membersNeedTeam',
                    'Pro is for one person. A Team plan lets you add members, from 3 seats up.'
                )
              : t('billing.seatsFull', {
                    defaultValue:
                        'All {{seats}} seats of your plan are in use. Move to a bigger Team plan to add more people.',
                    seats: (details?.limit || 0) + 1,
                });

    const message =
        code === 'PLAN_LIMIT_REACHED' && details?.resource === 'member'
            ? memberMessage()
            : code === 'FEATURE_NOT_IN_PLAN'
              ? t('billing.featureNotInPlan', {
                    defaultValue:
                        'Your {{plan}} plan does not include {{feature}}.',
                    plan: details?.plan,
                    feature: featureLabel(details?.feature),
                })
              : t('billing.limitReached', {
                    defaultValue:
                        'Your {{plan}} plan allows {{limit}} {{resource}}. You are at {{current}}.',
                    plan: details?.plan,
                    limit:
                        details?.resource === 'storage'
                            ? `${Math.round((details.limit || 0) / (1024 * 1024))} MB`
                            : details?.limit,
                    resource: resourceLabel(details?.resource),
                    current:
                        details?.resource === 'storage'
                            ? `${Math.round((details.current || 0) / (1024 * 1024))} MB`
                            : details?.current,
                });

    const close = () => setDetail(null);

    return (
        <Dialog
            title={
                contactForSeats
                    ? t('billing.seatsFullTitle', 'Every seat is taken')
                    : t('billing.upgradeTitle', 'Plan limit reached')
            }
            description={message}
            onClose={close}
            size="sm"
            backdropTestId="upgrade-modal"
            footer={
                <>
                    <Button variant="secondary" onClick={close}>
                        {t('common.close', 'Close')}
                    </Button>
                    {contactForSeats ? (
                        <a
                            href={`mailto:${CONTACT_EMAIL}`}
                            onClick={close}
                            className={buttonClass()}
                            data-testid="upgrade-modal-contact-cta"
                        >
                            {t('billing.contactUs', 'Contact us')}
                        </a>
                    ) : (
                        <Button
                            onClick={() => {
                                close();
                                navigate('/profile?section=billing');
                            }}
                            data-testid="upgrade-modal-cta"
                        >
                            {t('billing.seePlans', 'See plans')}
                        </Button>
                    )}
                </>
            }
        >
            {contactForSeats ? (
                <p data-testid="upgrade-modal-contact">
                    {t('billing.seatsContactHint', {
                        defaultValue:
                            'Email {{email}} and we will add seats to your plan.',
                        email: CONTACT_EMAIL,
                    })}
                </p>
            ) : (
                <p>
                    {t(
                        'billing.upgradeHint',
                        'What you already have stays as it is.'
                    )}
                </p>
            )}
        </Dialog>
    );
};

export default UpgradeModal;
