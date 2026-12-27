import React, { useState } from 'react';
import { Location } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
    ChartBarIcon,
    ClipboardDocumentCheckIcon,
    LightBulbIcon,
} from '@heroicons/react/24/outline';
import SidebarSection, { SidebarList, SidebarRow } from './SidebarSection';

interface SidebarInsightsProps {
    handleNavClick: (path: string, title: string, icon: JSX.Element) => void;
    location: Location;
}

const SidebarInsights: React.FC<SidebarInsightsProps> = ({
    handleNavClick,
    location,
}) => {
    const { t } = useTranslation();
    const [isCollapsed, setIsCollapsed] = useState(() => {
        return localStorage.getItem('insightsSidebarCollapsed') !== 'false';
    });

    const toggleCollapsed = () => {
        const next = !isCollapsed;
        setIsCollapsed(next);
        localStorage.setItem('insightsSidebarCollapsed', String(next));
    };

    const links = [
        {
            path: '/insights/weekly-review',
            title: t('weeklyReview.title', 'Weekly Review'),
            icon: (
                <ClipboardDocumentCheckIcon className="h-4 w-4 flex-shrink-0" />
            ),
        },
        {
            path: '/insights/productivity',
            title: t('sidebar.productivityAssistant', 'Productivity Assistant'),
            icon: <LightBulbIcon className="h-4 w-4 flex-shrink-0" />,
        },
        {
            path: '/insights/reports',
            title: t('sidebar.reports', 'Reports'),
            icon: <ChartBarIcon className="h-4 w-4 flex-shrink-0" />,
        },
    ];

    return (
        <SidebarSection
            label={t('sidebar.insights', 'Reports')}
            Icon={ChartBarIcon}
            canExpand
            expanded={!isCollapsed}
            onToggle={toggleCollapsed}
        >
            <SidebarList>
                {links.map((link) => (
                    <SidebarRow
                        key={link.path}
                        label={link.title}
                        active={location.pathname === link.path}
                        onClick={() =>
                            handleNavClick(link.path, link.title, link.icon)
                        }
                    />
                ))}
            </SidebarList>
        </SidebarSection>
    );
};

export default SidebarInsights;
