import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
    CalendarTask,
    WorkTime,
    fetchUnscheduledTasks,
    fetchWorkTime,
    firstFreeStart,
    removeWorkTime,
    saveWorkTime,
} from '../../utils/workTimeService';
import type { FocusScopeParams } from '../../utils/focus';
import { DEFAULT_DURATION } from '../DailyPlan/planUtils';
import { useToast } from '../Shared/ToastContext';

interface PlaceOptions {
    taskUid: string;
    date: string;
    minute: number;
    duration?: number | null;
    // The day the block sits on now, when it is being moved.
    fromDate?: string;
}

const EMPTY: WorkTime = { blocks: [], busy: [] };

// Loads the work time between two dates and the tasks still without any, and
// saves changes to them.
export const useWorkTime = (
    from: string,
    to: string,
    scope: FocusScopeParams,
    scopeKey: string
) => {
    const { t } = useTranslation();
    const { showErrorToast } = useToast();
    const [workTime, setWorkTime] = useState<WorkTime>(EMPTY);
    const [unscheduled, setUnscheduled] = useState<CalendarTask[]>([]);
    const latest = useRef(0);

    const reload = useCallback(async () => {
        const request = ++latest.current;
        try {
            const [nextWorkTime, nextUnscheduled] = await Promise.all([
                fetchWorkTime(from, to, scope),
                fetchUnscheduledTasks(scope),
            ]);
            if (request !== latest.current) return;
            setWorkTime(nextWorkTime);
            setUnscheduled(nextUnscheduled);
        } catch {
            if (request !== latest.current) return;
            showErrorToast(
                t(
                    'calendar.workTimeLoadError',
                    "Couldn't load your work time. Try again."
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

    const place = async ({
        taskUid,
        date,
        minute,
        duration,
        fromDate,
    }: PlaceOptions): Promise<boolean> => {
        const length = duration || DEFAULT_DURATION;
        const start = firstFreeStart(
            workTime.busy.filter(
                (slot) => slot.date === date && slot.task_uid !== taskUid
            ),
            minute,
            length
        );
        if (start === null) {
            showErrorToast(
                t(
                    'calendar.dayFull',
                    'There is no room for that after this time. Pick an earlier time or a shorter length.'
                )
            );
            return false;
        }
        const slot = {
            date,
            task_uid: taskUid,
            start_minute: start,
            duration_minutes: length,
        };
        const move = <T extends { task_uid: string; date: string }>(
            list: T[]
        ) =>
            list.map((item) =>
                item.task_uid === taskUid && item.date === fromDate
                    ? { ...item, ...slot }
                    : item
            );
        setWorkTime((current) => ({
            blocks: move(current.blocks),
            busy: move(current.busy),
        }));
        try {
            await saveWorkTime(slot, fromDate);
            return true;
        } catch {
            showErrorToast(
                t(
                    'calendar.workTimeSaveError',
                    "Couldn't save the work time. Try again."
                )
            );
            return false;
        } finally {
            await reload();
        }
    };

    const remove = async (date: string, taskUid: string) => {
        try {
            await removeWorkTime(date, taskUid);
        } catch {
            showErrorToast(
                t(
                    'calendar.workTimeSaveError',
                    "Couldn't save the work time. Try again."
                )
            );
        }
        await reload();
    };

    return { blocks: workTime.blocks, unscheduled, place, remove, reload };
};
