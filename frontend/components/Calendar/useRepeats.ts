import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { FocusScopeParams } from '../../utils/focus';
import { TaskRepeats, fetchTaskRepeats } from '../../utils/tasksService';
import { useToast } from '../Shared/ToastContext';

// The later days that repeating tasks fall on between two dates. The server
// works them out from the repeat rules; none of them exist as tasks yet.
export const useRepeats = (
    from: string,
    to: string,
    scope: FocusScopeParams,
    scopeKey: string
) => {
    const { t } = useTranslation();
    const { showErrorToast } = useToast();
    const [repeats, setRepeats] = useState<TaskRepeats[]>([]);
    const latest = useRef(0);

    const reload = useCallback(async () => {
        const request = ++latest.current;
        try {
            const next = await fetchTaskRepeats(from, to, scope);
            if (request === latest.current) setRepeats(next);
        } catch {
            if (request !== latest.current) return;
            showErrorToast(
                t(
                    'calendar.repeatsLoadError',
                    "Couldn't load repeating tasks. Try again."
                )
            );
        }
    }, [from, to, scopeKey]);

    useEffect(() => {
        void reload();
        return () => {
            latest.current++;
        };
    }, [reload]);

    return { repeats, reload };
};
