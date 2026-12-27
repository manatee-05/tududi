import React, { useState } from 'react';
import { Location } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
    Squares2X2Icon,
    ViewColumnsIcon,
    RectangleGroupIcon,
} from '@heroicons/react/24/outline';
import { useStore } from '../../store/useStore';
import SidebarSection, { SidebarList, SidebarRow } from './SidebarSection';

interface SidebarBoardsProps {
    handleNavClick: (path: string, title: string, icon: JSX.Element) => void;
    location: Location;
}

const SidebarBoards: React.FC<SidebarBoardsProps> = ({
    handleNavClick,
    location,
}) => {
    const { t } = useTranslation();
    const eisenhowerEnabled = useStore(
        (state) => state.userSettingsStore.eisenhowerEnabled
    );
    const kanbanEnabled = useStore(
        (state) => state.userSettingsStore.kanbanEnabled
    );
    const [isCollapsed, setIsCollapsed] = useState(() => {
        return localStorage.getItem('boardsSidebarCollapsed') !== 'false';
    });

    if (!eisenhowerEnabled && !kanbanEnabled) return null;

    const toggleCollapsed = () => {
        const next = !isCollapsed;
        setIsCollapsed(next);
        localStorage.setItem('boardsSidebarCollapsed', String(next));
    };

    const boards = [
        eisenhowerEnabled && {
            path: '/boards/eisenhower',
            title: t('sidebar.eisenhower', 'Eisenhower Matrix'),
            icon: <Squares2X2Icon className="h-4 w-4 flex-shrink-0" />,
        },
        kanbanEnabled && {
            path: '/boards/kanban',
            title: t('sidebar.kanban', 'Kanban Board'),
            icon: <ViewColumnsIcon className="h-4 w-4 flex-shrink-0" />,
        },
    ].filter(Boolean) as { path: string; title: string; icon: JSX.Element }[];

    return (
        <SidebarSection
            label={t('sidebar.boards', 'Boards')}
            Icon={RectangleGroupIcon}
            canExpand
            expanded={!isCollapsed}
            onToggle={toggleCollapsed}
        >
            <SidebarList>
                {boards.map((board) => (
                    <SidebarRow
                        key={board.path}
                        label={board.title}
                        active={location.pathname === board.path}
                        onClick={() =>
                            handleNavClick(board.path, board.title, board.icon)
                        }
                    />
                ))}
            </SidebarList>
        </SidebarSection>
    );
};

export default SidebarBoards;
