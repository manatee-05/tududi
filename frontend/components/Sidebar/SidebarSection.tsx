import React from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronRightIcon, PlusIcon } from '@heroicons/react/24/outline';

// Every row in the sidebar has the same height and the same place for its
// icon, open or collapsed. The active row is marked with aria-current, which
// is what the gliding pill (ActivePill) looks for.
export const ROW_CLASS =
    'relative flex items-center min-h-[32px] max-phone:min-h-[44px] rounded-item text-sm max-phone:text-[16px] transition-colors duration-fast ease-standard hover:bg-gray-100/70 dark:hover:bg-gray-700/60 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-500';
export const ROW_IDLE = 'text-gray-700 dark:text-gray-300';
export const ROW_ACTIVE = 'text-gray-900 dark:text-gray-50 font-semibold';
export const ICON_CLASS = 'h-[18px] w-[18px] shrink-0';

const SMALL_BUTTON =
    'hit-area flex h-6 w-6 max-phone:h-11 max-phone:w-9 items-center justify-center rounded-md text-gray-400 dark:text-gray-500 hover:text-gray-900 dark:hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500';

interface SidebarRowProps {
    label: React.ReactNode;
    active: boolean;
    onClick: () => void;
    // Shown at the end of the row, such as an unpin button
    action?: React.ReactNode;
    // Lines up with the label of the section it belongs to
    nested?: boolean;
    icon?: React.ReactNode;
    testId?: string;
}

// One link in the sidebar.
export const SidebarRow: React.FC<SidebarRowProps> = ({
    label,
    active,
    onClick,
    action,
    nested = true,
    icon,
    testId,
}) => (
    <div
        className={`group ${ROW_CLASS} ${active ? ROW_ACTIVE : ROW_IDLE}`}
        aria-current={active ? 'page' : undefined}
    >
        <button
            type="button"
            onClick={onClick}
            data-testid={testId}
            className={`flex min-w-0 flex-1 items-center gap-[11px] self-stretch rounded-item pr-2 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-500 ${
                nested && !icon ? 'pl-10' : 'pl-[11px]'
            }`}
        >
            {icon}
            <span className="min-w-0 truncate">{label}</span>
        </button>
        {action && <span className="flex shrink-0 pr-2">{action}</span>}
    </div>
);

interface SidebarSectionProps {
    label: string;
    Icon: React.ComponentType<{ className?: string }>;
    active?: boolean;
    count?: number;
    // Opens the section's own page. Without it the label unfolds the list.
    onOpen?: () => void;
    addLabel?: string;
    onAdd?: () => void;
    canExpand?: boolean;
    expanded?: boolean;
    onToggle?: () => void;
    children?: React.ReactNode;
}

// A destination that can unfold the things inside it. The label opens the
// page; the rest of the row and the arrow open and close the list.
const SidebarSection: React.FC<SidebarSectionProps> = ({
    label,
    Icon,
    active = false,
    count,
    onOpen,
    addLabel,
    onAdd,
    canExpand = false,
    expanded = false,
    onToggle,
    children,
}) => {
    const { t } = useTranslation();
    const toggle = () => {
        if (canExpand) onToggle?.();
    };
    return (
        <ul className="flex flex-col">
            <li
                className={`group ${ROW_CLASS} cursor-pointer pr-1.5 ${active ? ROW_ACTIVE : ROW_IDLE}`}
                aria-current={active ? 'page' : undefined}
                onClick={toggle}
            >
                <button
                    type="button"
                    onClick={(event) => {
                        event.stopPropagation();
                        if (onOpen) onOpen();
                        else toggle();
                    }}
                    className="flex min-w-0 items-center gap-[11px] self-stretch rounded-item pl-[11px] pr-2 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-500"
                >
                    <Icon
                        className={`${ICON_CLASS} ${active ? 'text-blue-600 dark:text-blue-400' : 'text-gray-500 dark:text-gray-400'}`}
                    />
                    {label}
                </button>
                <span className="ml-auto flex items-center">
                    {onAdd && (
                        <button
                            type="button"
                            onClick={(event) => {
                                event.stopPropagation();
                                onAdd();
                            }}
                            className={`${SMALL_BUTTON} opacity-0 transition-opacity duration-fast group-hover:opacity-100 group-focus-within:opacity-100 touch:opacity-100`}
                            aria-label={addLabel}
                            title={addLabel}
                        >
                            <PlusIcon className="h-4 w-4" />
                        </button>
                    )}
                    {!!count && (
                        <span className="min-w-6 px-0.5 text-right text-xs font-normal tabular-nums text-gray-400 dark:text-gray-500">
                            {count}
                        </span>
                    )}
                    {canExpand && (
                        <button
                            type="button"
                            onClick={(event) => {
                                event.stopPropagation();
                                toggle();
                            }}
                            aria-expanded={expanded}
                            aria-label={
                                expanded
                                    ? t(
                                          'sidebar.collapseList',
                                          'Collapse {{name}}',
                                          { name: label }
                                      )
                                    : t(
                                          'sidebar.expandList',
                                          'Expand {{name}}',
                                          { name: label }
                                      )
                            }
                            className={SMALL_BUTTON}
                        >
                            <ChevronRightIcon
                                className={`h-3 w-3 transition-transform duration-fast ease-standard ${expanded ? 'rotate-90' : ''}`}
                            />
                        </button>
                    )}
                </span>
            </li>
            {canExpand && expanded && (
                <li className="list-none p-0">{children}</li>
            )}
        </ul>
    );
};

// A long list scrolls inside its section instead of pushing the rest away.
export const SidebarList: React.FC<{ children: React.ReactNode }> = ({
    children,
}) => (
    <div className="mb-1.5 flex max-h-[176px] flex-col overflow-y-auto max-phone:max-h-[336px]">
        {children}
    </div>
);

export default SidebarSection;
