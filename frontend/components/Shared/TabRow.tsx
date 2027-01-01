import React from 'react';
import NewItemButton from './NewItemButton';

interface TabRowProps {
    // The tabs, in their own flex container
    children: React.ReactNode;
    // Adds what the open tab lists. Leave it out for a tab with nothing to
    // add, or for someone who may not add to it.
    add?: { label: string; onClick: () => void } | null;
    testId?: string;
}

// The row of tabs on a detail page, with the button that adds to the open tab
// at its right end. When the tabs are wider than the screen they scroll
// sideways and the button stays where it is.
const TabRow: React.FC<TabRowProps> = ({ children, add, testId }) => (
    <div className="mb-4 flex items-center justify-between gap-2 min-h-[2.5rem]">
        <div className="flex min-w-0 self-stretch overflow-x-auto whitespace-nowrap scrollbar-hide">
            {children}
        </div>
        {add && <NewItemButton {...add} testId={testId} />}
    </div>
);

export default TabRow;
