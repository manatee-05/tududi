import React from 'react';
import { useTranslation } from 'react-i18next';
import { CheckIcon } from '@heroicons/react/24/solid';

interface TaskCheckboxProps {
    name: string;
    checked: boolean;
    onToggle: () => void;
    // Why it can't be ticked, such as a later repeat. Shown as a tooltip.
    lockedReason?: string;
    // On a calendar item: smaller, and in the color of the item's text.
    onItem?: boolean;
    className?: string;
}

const swallow = (e: React.SyntheticEvent) => e.stopPropagation();

// Completes a task from any list or calendar. The box is small but the button
// around it is at least 32px, and pressing it never opens, expands or drags
// what it sits on.
const TaskCheckbox: React.FC<TaskCheckboxProps> = ({
    name,
    checked,
    onToggle,
    lockedReason,
    onItem = false,
    className = '',
}) => {
    const { t } = useTranslation();
    const locked = !!lockedReason;

    const size = onItem
        ? 'w-[32px] min-h-[28px] -ml-1.5 -mr-1 -my-1.5'
        : 'h-[32px] w-[32px] -ml-1.5 -my-1 touch:h-[40px] touch:w-[40px] touch:-my-2';
    const box = onItem
        ? `h-3.5 w-3.5 rounded-[3px] border-current ${
              locked ? '' : 'group-hover/check:bg-current/20'
          }`
        : `h-[18px] w-[18px] rounded ${
              checked
                  ? 'border-green-600 bg-green-600 text-white'
                  : 'border-gray-500 text-green-700 dark:border-gray-400 dark:text-green-400'
          } ${
              locked || checked
                  ? ''
                  : 'group-hover/check:border-green-600 group-hover/check:bg-green-50 dark:group-hover/check:border-green-400 dark:group-hover/check:bg-green-900/40'
          }`;

    return (
        <button
            type="button"
            role="checkbox"
            aria-checked={checked}
            aria-disabled={locked || undefined}
            aria-label={
                checked
                    ? t('tasks.reopenNamed', 'Reopen {{name}}', { name })
                    : t('calendar.complete', 'Complete {{name}}', { name })
            }
            title={lockedReason}
            data-no-drag
            draggable={false}
            onPointerDown={swallow}
            onMouseDown={swallow}
            onTouchStart={swallow}
            onKeyDown={swallow}
            onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                if (!locked) onToggle();
            }}
            className={`group/check flex shrink-0 items-center justify-center rounded-lg focus:outline-none focus-visible:ring-2 ${
                onItem
                    ? 'focus-visible:ring-inset focus-visible:ring-current'
                    : 'focus-visible:ring-blue-500'
            } ${locked ? 'cursor-default' : 'cursor-pointer'} ${size} ${className}`}
        >
            <span
                className={`flex items-center justify-center border transition-colors ${box} ${
                    locked && !checked ? 'border-dashed opacity-60' : ''
                }`}
            >
                <CheckIcon
                    aria-hidden="true"
                    className={`${onItem ? 'h-2.5 w-2.5' : 'h-3 w-3'} ${
                        checked
                            ? ''
                            : locked
                              ? 'opacity-0'
                              : 'opacity-0 group-hover/check:opacity-60'
                    }`}
                />
            </span>
        </button>
    );
};

export default TaskCheckbox;
