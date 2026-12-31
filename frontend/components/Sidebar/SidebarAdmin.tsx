import React from 'react';
import { Location } from 'react-router-dom';
import {
    RectangleStackIcon,
    ShieldCheckIcon,
} from '@heroicons/react/24/outline';
import { useStore } from '../../store/useStore';
import { useTranslation } from 'react-i18next';
import { canOpenAccess } from '../../entities/Role';
import SidebarSection from './SidebarSection';

interface SidebarAdminProps {
    handleNavClick: (path: string, title: string) => void;
    location: Location;
    currentUser: { is_admin?: boolean; role?: string };
}

const SidebarAdmin: React.FC<SidebarAdminProps> = ({
    handleNavClick,
    location,
    currentUser,
}) => {
    const { t } = useTranslation();
    const templatesFeatureEnabled = useStore(
        (state) => state.userSettingsStore.templatesEnabled
    );
    const visibleSections = useStore(
        (state) => state.userSettingsStore.sidebarVisibleSections
    );
    const templatesEnabled =
        templatesFeatureEnabled && visibleSections.templates !== false;
    const accessVisible =
        canOpenAccess(currentUser) && visibleSections.access !== false;

    if (!templatesEnabled && !accessVisible) {
        return null;
    }

    return (
        <>
            {templatesEnabled && (
                <SidebarSection
                    label={t('navigation.templates', 'Templates')}
                    Icon={RectangleStackIcon}
                    active={location.pathname.startsWith('/templates')}
                    onOpen={() =>
                        handleNavClick(
                            '/templates',
                            t('navigation.templates', 'Templates')
                        )
                    }
                />
            )}
            {accessVisible && (
                <SidebarSection
                    label={t('adminArea.title', 'Administration')}
                    Icon={ShieldCheckIcon}
                    active={location.pathname.startsWith('/admin')}
                    onOpen={() =>
                        handleNavClick(
                            '/admin',
                            t('adminArea.title', 'Administration')
                        )
                    }
                />
            )}
        </>
    );
};

export default SidebarAdmin;
