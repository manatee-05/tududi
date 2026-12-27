import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { WorkBlock } from '../../utils/workTimeService';
import { parseDateString, formatDate } from '../../utils/dateUtils';
import { FORM } from '../../constants/formClasses';
import DurationChips from '../DailyPlan/DurationChips';
import Button from '../Shared/Button';
import Dialog from '../Shared/Dialog';
import TimeInput from '../Shared/TimeInput';
import { minuteToTime, timeToMinute } from './calendarLayout';

interface WorkTimeDialogProps {
    block: WorkBlock;
    onSave: (minute: number, duration: number) => Promise<boolean>;
    onRemove: () => Promise<void>;
    onOpenTask: () => void;
    onClose: () => void;
}

const WorkTimeDialog: React.FC<WorkTimeDialogProps> = ({
    block,
    onSave,
    onRemove,
    onOpenTask,
    onClose,
}) => {
    const { t } = useTranslation();
    const [time, setTime] = useState(minuteToTime(block.start_minute));
    const [duration, setDuration] = useState(block.duration_minutes);
    const [busy, setBusy] = useState(false);
    const day = parseDateString(block.date) as Date;

    const run = async (action: () => Promise<boolean | void>) => {
        setBusy(true);
        const result = await action();
        setBusy(false);
        if (result !== false) onClose();
    };

    return (
        <Dialog
            title={block.task.name}
            description={[
                t('calendar.workTimeOn', 'Work time on {{date}}', {
                    date: formatDate(day, 'long'),
                }),
                block.task.project?.name,
            ]
                .filter(Boolean)
                .join(', ')}
            onClose={onClose}
            size="sm"
            showClose
            locked={busy}
            onSubmit={(event) => {
                event.preventDefault();
                const minute = timeToMinute(time);
                if (minute !== null) void run(() => onSave(minute, duration));
            }}
            footer={
                <>
                    <Button
                        variant="ghost"
                        className="mr-auto !px-2"
                        disabled={busy}
                        onClick={() => void run(onRemove)}
                    >
                        {t('calendar.removeWorkTime', 'Remove Work Time')}
                    </Button>
                    <Button variant="secondary" onClick={onOpenTask}>
                        {t('calendar.editTask', 'Open Task')}
                    </Button>
                    <Button type="submit" disabled={busy || !time}>
                        {t('common.save', 'Save Changes')}
                    </Button>
                </>
            }
        >
            <div className="space-y-4">
                <div>
                    <span className={`${FORM.label} mb-1.5`}>
                        {t('calendar.startTime', 'Start time')}
                    </span>
                    <TimeInput
                        value={time}
                        onCommit={setTime}
                        ariaLabel={t('calendar.startTime', 'Start time')}
                        className={`${FORM.input} w-32`}
                    />
                </div>
                <div>
                    <span className={`${FORM.label} mb-1.5`}>
                        {t('dailyPlan.duration', 'How Long')}
                    </span>
                    <DurationChips
                        value={duration}
                        onChange={setDuration}
                        size="md"
                    />
                </div>
            </div>
        </Dialog>
    );
};

export default WorkTimeDialog;
