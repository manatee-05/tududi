import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
    BookOpenIcon,
    CheckIcon,
    FolderIcon,
    InboxIcon,
    PlusIcon,
    Squares2X2Icon,
    TagIcon,
} from '@heroicons/react/24/outline';
import { useKeyboardShortcuts } from '../../hooks/useKeyboardShortcuts';
import {
    KeyboardShortcutsConfig,
    ShortcutAction,
    formatShortcutDisplay,
    getDefaultShortcuts,
    getShortcutByAction,
} from '../../utils/keyboardShortcutsService';

export type CreateActions = Record<ShortcutAction, () => void>;

interface CreateOptions {
    openTaskModal: () => void;
    openProjectModal: () => void;
    onCreateNote: () => void;
    openAreaModal: (area: null) => void;
    openTagModal: (tag: null) => void;
    keyboardShortcuts?: KeyboardShortcutsConfig | null;
}

// What can be created from anywhere, with its keyboard shortcuts. The sidebar
// calls this whether it is open, collapsed or hidden, so the shortcuts work
// everywhere.
export const useCreateActions = ({
    openTaskModal,
    openProjectModal,
    onCreateNote,
    openAreaModal,
    openTagModal,
    keyboardShortcuts,
}: CreateOptions) => {
    const navigate = useNavigate();
    const shortcuts = useMemo(
        () => keyboardShortcuts?.shortcuts || getDefaultShortcuts(),
        [keyboardShortcuts]
    );
    const actions: CreateActions = {
        inbox: () => navigate('/inbox'),
        task: openTaskModal,
        project: openProjectModal,
        note: onCreateNote,
        area: () => openAreaModal(null),
        tag: () => openTagModal(null),
    };
    useKeyboardShortcuts(
        shortcuts,
        actions,
        keyboardShortcuts?.enabled ?? true
    );
    return { actions, shortcuts };
};

const ITEMS = [
    { action: 'inbox', label: 'Inbox', Icon: InboxIcon },
    { action: 'task', label: 'Task', Icon: CheckIcon },
    { action: 'project', label: 'Project', Icon: FolderIcon },
    { action: 'note', label: 'Note', Icon: BookOpenIcon },
    { action: 'area', label: 'Area', Icon: Squares2X2Icon },
    { action: 'tag', label: 'Tag', Icon: TagIcon },
] as const;

const SidebarCreateMenu: React.FC<ReturnType<typeof useCreateActions>> = ({
    actions,
    shortcuts,
}) => {
    const { t } = useTranslation();
    const [isOpen, setIsOpen] = useState(false);
    const ref = useRef<HTMLDivElement>(null);

    useEffect(() => {
        if (!isOpen) return undefined;
        const close = (event: MouseEvent | KeyboardEvent) => {
            if (
                event instanceof KeyboardEvent
                    ? event.key === 'Escape'
                    : !ref.current?.contains(event.target as Node)
            ) {
                setIsOpen(false);
            }
        };
        document.addEventListener('mousedown', close);
        document.addEventListener('keydown', close);
        return () => {
            document.removeEventListener('mousedown', close);
            document.removeEventListener('keydown', close);
        };
    }, [isOpen]);

    return (
        <div ref={ref} className="relative">
            <button
                type="button"
                onClick={() => setIsOpen((open) => !open)}
                aria-expanded={isOpen}
                aria-label={t('sidebar.createNew', 'Create New')}
                title={t('sidebar.createNew', 'Create New')}
                className="hit-area flex h-8 w-8 items-center justify-center rounded-item text-gray-500 transition-colors duration-fast hover:bg-gray-100 hover:text-gray-900 dark:text-gray-400 dark:hover:bg-gray-700 dark:hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
            >
                <PlusIcon className="h-[18px] w-[18px]" />
            </button>
            {isOpen && (
                <div className="absolute right-0 top-full z-50 mt-1 w-52 animate-dialog-in rounded-nav border border-gray-200 bg-white p-1.5 shadow-lg dark:border-gray-700 dark:bg-gray-900">
                    {ITEMS.map(({ action, label, Icon }) => {
                        const shortcut = getShortcutByAction(shortcuts, action);
                        return (
                            <button
                                key={action}
                                type="button"
                                onClick={() => {
                                    setIsOpen(false);
                                    actions[action]();
                                }}
                                className="flex min-h-[36px] w-full items-center gap-[11px] rounded-item px-[11px] text-left text-sm text-gray-700 hover:bg-gray-100 dark:text-gray-200 dark:hover:bg-gray-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-500"
                            >
                                <Icon className="h-[18px] w-[18px] shrink-0 text-gray-500 dark:text-gray-400" />
                                {t(`dropdown.${action}`, label)}
                                {shortcut && (
                                    <span className="ml-auto text-xs text-gray-400 dark:text-gray-500">
                                        {formatShortcutDisplay(shortcut)}
                                    </span>
                                )}
                            </button>
                        );
                    })}
                </div>
            )}
        </div>
    );
};

export default SidebarCreateMenu;
