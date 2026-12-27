import React, { useEffect, useState } from 'react';
import { Skeleton } from '../Shared/Skeleton';
import { Navigate, useLocation } from 'react-router-dom';
import { fetchBillingStatus } from '../../utils/billingService';

// On an instance that sells access, an account with no subscription is sent
// to the subscription page before it can reach the app. The server enforces
// this on every request; this only keeps the browser from rendering an app
// whose every call would answer 402.
//
// Nothing renders until the first answer arrives: rendering the app first
// made a new account see it flash before the subscription page replaced it.
// A self-hosted install answers 404 straight away, so it waits on nothing
// more than that one request.
const SubscriptionGate: React.FC<{ children: React.ReactNode }> = ({
    children,
}) => {
    const location = useLocation();
    const [locked, setLocked] = useState(false);
    const [checked, setChecked] = useState(false);

    useEffect(() => {
        let cancelled = false;
        fetchBillingStatus()
            .then((status) => {
                if (cancelled) return;
                setLocked(
                    !!status.subscription_required &&
                        !status.active &&
                        !status.read_only
                );
            })
            .catch(() => {
                // 404 on self-hosted, or a transient failure: the server is
                // still the authority, so leave the app rendered.
            })
            .finally(() => {
                if (!cancelled) setChecked(true);
            });
        return () => {
            cancelled = true;
        };
    }, [location.pathname === '/profile']);

    if (!checked) {
        return <Skeleton kind="page" />;
    }
    if (locked && location.pathname !== '/profile') {
        return <Navigate to="/subscription/new" replace />;
    }
    return <>{children}</>;
};

export default SubscriptionGate;
