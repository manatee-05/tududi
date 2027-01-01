import React from 'react';
import { PlusIcon } from '@heroicons/react/24/outline';

// The "New <entity>" action for a list. It sits at the right end of the row
// above the list: a list page's title row, a row of tabs, or a section's
// heading. Keep every list using this so the button stays in the same place
// with the same look. On phones the blue one shrinks to the plus icon.
interface NewItemButtonProps {
    label: string;
    onClick: () => void;
    testId?: string;
    // Gray instead of blue, for a list that is one part of a page and for a
    // second button beside the main one.
    quiet?: boolean;
    // Says more than the label when several buttons share it, such as one
    // per person. It must contain the label's words.
    ariaLabel?: string;
}

const BASE =
    'flex shrink-0 items-center justify-center gap-1.5 h-9 min-w-9 px-2.5 sm:px-3 text-sm font-medium whitespace-nowrap rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 transition-colors';
const PRIMARY =
    'bg-blue-600 text-white shadow-sm hover:bg-blue-700 dark:bg-blue-500 dark:hover:bg-blue-600 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-gray-900';
const QUIET =
    'bg-gray-200/80 text-gray-800 hover:bg-gray-300/80 dark:bg-gray-700/80 dark:text-gray-100 dark:hover:bg-gray-600';

const NewItemButton: React.FC<NewItemButtonProps> = ({
    label,
    onClick,
    testId,
    quiet = false,
    ariaLabel,
}) => (
    <button
        type="button"
        onClick={onClick}
        data-testid={testId}
        aria-label={ariaLabel ?? label}
        title={ariaLabel ?? label}
        className={`${BASE} ${quiet ? QUIET : PRIMARY}`}
    >
        <PlusIcon className="w-5 h-5 sm:w-4 sm:h-4" />
        <span className={quiet ? undefined : 'hidden sm:inline'}>{label}</span>
    </button>
);

export default NewItemButton;
