import React from 'react';
import { Location } from 'react-router-dom';
import { FireIcon } from '@heroicons/react/24/outline';
import { useTranslation } from 'react-i18next';
import SidebarSection from './SidebarSection';

interface SidebarHabitsProps {
    handleNavClick: (path: string, title: string, icon: JSX.Element) => void;
    location: Location;
    isDarkMode: boolean;
    openNewHabit: () => void;
}

const SidebarHabits: React.FC<SidebarHabitsProps> = ({
    handleNavClick,
    location,
}) => {
    const { t } = useTranslation();

    return (
        <SidebarSection
            label={t('sidebar.habits', 'Habits')}
            Icon={FireIcon}
            active={location.pathname.startsWith('/habit')}
            onOpen={() =>
                handleNavClick(
                    '/habits',
                    'Habits',
                    <FireIcon className="h-5 w-5 mr-2" />
                )
            }
        />
    );
};

export default SidebarHabits;
