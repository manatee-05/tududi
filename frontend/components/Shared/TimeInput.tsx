import React, { useEffect, useState } from 'react';
import {
    formatClock,
    parseTimeInput,
    useTimeFormat,
} from '../../utils/timeFormat';

interface TimeInputProps {
    value: string; // HH:mm, or empty
    onCommit: (value: string) => void;
    ariaLabel: string;
    className?: string;
}

// A typed time that follows the person's 12 or 24 hour setting. The browser's
// own time field can't: it always uses the format of the device.
const TimeInput: React.FC<TimeInputProps> = ({
    value,
    onCommit,
    ariaLabel,
    className = '',
}) => {
    const format = useTimeFormat();
    const shown = value ? formatClock(value) : '';
    const [draft, setDraft] = useState(shown);
    useEffect(() => setDraft(shown), [shown]);

    const commit = () => {
        const parsed = draft.trim() ? parseTimeInput(draft) : '';
        if (parsed === null) {
            setDraft(shown);
            return;
        }
        setDraft(parsed ? formatClock(parsed) : '');
        if (parsed !== value) onCommit(parsed);
    };

    return (
        <input
            type="text"
            value={draft}
            placeholder={format === '12' ? '9:00 AM' : '09:00'}
            aria-label={ariaLabel}
            onChange={(e) => setDraft(e.target.value)}
            onFocus={(e) => e.target.select()}
            onBlur={commit}
            onKeyDown={(e) => {
                if (e.key === 'Enter') {
                    e.preventDefault();
                    commit();
                } else if (e.key === 'Escape') {
                    setDraft(shown);
                }
            }}
            className={className}
        />
    );
};

export default TimeInput;
