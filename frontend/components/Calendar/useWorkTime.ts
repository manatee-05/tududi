import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { format } from 'date-fns';
import {
    CalendarTask,
    WorkTime,
    fetchUnscheduledTasks,
    fetchWorkTime,
    firstFreeStart,
    removeWorkTime,
    saveWorkTime,
} from '../../utils/workTimeService';
import { OfflineQueuedError } from '../../utils/authUtils';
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

interface WorkTimeState extends WorkTime {
    unscheduled: CalendarTask[];
}
type Change = (state: WorkTimeState) => WorkTimeState;

const EMPTY: WorkTimeState = { blocks: [], busy: [], unscheduled: [] };

// Whether `a` is listed before `b`.
const comesBefore = (a: CalendarTask, b: CalendarTask) => {
    if (a.due_date !== b.due_date) {
        return !b.due_date || (!!a.due_date && a.due_date < b.due_date);
    }
    return Number(a.priority ?? -1) >= Number(b.priority ?? -1);
};

// Puts a task where the server would list it: soonest due first, then by
// priority.
export const withUnscheduled = (
    tasks: CalendarTask[],
    task: CalendarTask
): CalendarTask[] => {
    if (tasks.some(({ uid }) => uid === task.uid)) return tasks;
    const at = tasks.findIndex((other) => comesBefore(task, other));
    const index = at === -1 ? tasks.length : at;
    return [...tasks.slice(0, index), task, ...tasks.slice(index)];
};

// Loads the work time between two dates and the tasks still without any, and
// saves changes to them. A change shows at once: `saved` is what the server
// has, and the changes still on their way to it are drawn on top.
export const useWorkTime = (
    from: string,
    to: string,
    scope: FocusScopeParams,
    scopeKey: string
) => {
    const { t } = useTranslation();
    const { showErrorToast, showUndoToast } = useToast();
    const saved = useRef(EMPTY);
    const pending = useRef<Change[]>([]);
    // Saving rewrites a whole day, so two saves at once could undo each other.
    const queue = useRef<Promise<unknown>>(Promise.resolve());
    const latest = useRef(0);
    const [shown, setShown] = useState(EMPTY);

    const current = () =>
        pending.current.reduce((state, change) => change(state), saved.current);

    const reload = useCallback(async () => {
        const request = ++latest.current;
        try {
            const [workTime, unscheduled] = await Promise.all([
                fetchWorkTime(from, to, scope),
                fetchUnscheduledTasks(scope),
            ]);
            if (request !== latest.current) return;
            saved.current = { ...workTime, unscheduled };
            setShown(current());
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
    const latestReload = useRef(reload);
    latestReload.current = reload;

    useEffect(() => {
        void reload();
        return () => {
            latest.current++;
        };
    }, [reload]);

    const commit = (
        change: Change,
        save: () => Promise<unknown>
    ): Promise<boolean> => {
        pending.current = [...pending.current, change];
        setShown(current());

        const run = async () => {
            let failure: unknown;
            try {
                await save();
            } catch (error) {
                failure = error;
            }
            // Offline, the change is kept on this device and sent later.
            const offline = failure instanceof OfflineQueuedError;
            const ok = !failure || offline;
            if (ok) saved.current = change(saved.current);
            pending.current = pending.current.filter((c) => c !== change);
            // Anything loading now was asked for before this was saved.
            latest.current++;
            setShown(current());
            if (failure) {
                showErrorToast(
                    t(
                        'calendar.workTimeSaveError',
                        "Couldn't save the work time. Try again."
                    ),
                    failure
                );
            }
            if (pending.current.length === 0 && !offline) {
                void latestReload.current();
            }
            return ok;
        };
        const result = queue.current.then(run);
        queue.current = result;
        return result;
    };

    // Where a block would start: at `minute`, or after the blocks in the way.
    // Null when the rest of the day has no room for it.
    const freeStart = (
        taskUid: string,
        date: string,
        minute: number,
        duration: number
    ) =>
        firstFreeStart(
            current().busy.filter(
                (slot) => slot.date === date && slot.task_uid !== taskUid
            ),
            minute,
            duration
        );

    const place = async ({
        taskUid,
        date,
        minute,
        duration,
        fromDate,
    }: PlaceOptions): Promise<boolean> => {
        const length = duration || DEFAULT_DURATION;
        const start = freeStart(taskUid, date, minute, length);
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
        const today = format(new Date(), 'yyyy-MM-dd');
        const change: Change = ({ blocks, busy, unscheduled }) => {
            const stays = (item: { task_uid: string; date: string }) =>
                item.task_uid !== taskUid ||
                (item.date !== date && item.date !== fromDate);
            const moved = blocks.find(
                (block) =>
                    block.task_uid === taskUid &&
                    block.date === (fromDate ?? date)
            );
            const task =
                moved?.task ?? unscheduled.find(({ uid }) => uid === taskUid);
            return {
                blocks: [
                    ...blocks.filter(stays),
                    ...(task ? [{ done: false, ...moved, ...slot, task }] : []),
                ],
                busy: [...busy.filter(stays), slot],
                unscheduled:
                    date >= today
                        ? unscheduled.filter(({ uid }) => uid !== taskUid)
                        : unscheduled,
            };
        };
        return commit(change, () => saveWorkTime(slot, fromDate));
    };

    const remove = async (date: string, taskUid: string) => {
        const block = current().blocks.find(
            (item) => item.date === date && item.task_uid === taskUid
        );
        const today = format(new Date(), 'yyyy-MM-dd');
        const change: Change = ({ blocks, busy, unscheduled }) => {
            const stays = (item: { task_uid: string; date: string }) =>
                item.task_uid !== taskUid || item.date !== date;
            const left = busy.filter(stays);
            const planned = left.some(
                (slot) => slot.task_uid === taskUid && slot.date >= today
            );
            return {
                blocks: blocks.filter(stays),
                busy: left,
                unscheduled:
                    block && !block.done && !planned
                        ? withUnscheduled(unscheduled, block.task)
                        : unscheduled,
            };
        };
        const removed = await commit(change, () =>
            removeWorkTime(date, taskUid)
        );
        if (removed && block) {
            showUndoToast(
                t('calendar.workTimeRemoved', 'Work time removed.'),
                () =>
                    void place({
                        taskUid,
                        date,
                        minute: block.start_minute,
                        duration: block.duration_minutes,
                    })
            );
        }
    };

    return {
        blocks: shown.blocks,
        busy: shown.busy,
        unscheduled: shown.unscheduled,
        freeStart,
        place,
        remove,
        reload,
    };
};
