import React from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import SidebarGroups, {
    type SidebarGroupsProps,
} from './Sidebar/SidebarGroups';

type BrowsePageProps = Omit<
    SidebarGroupsProps,
    'handleNavClick' | 'location' | 'cards'
>;

// The Browse tab on phones: the sidebar's list as a page.
const BrowsePage: React.FC<BrowsePageProps> = (props) => {
    const { t } = useTranslation();
    const navigate = useNavigate();
    const location = useLocation();
    return (
        <div className="mx-auto max-w-xl px-3 pb-6" data-testid="browse-page">
            <h1 className="mb-4 px-1 font-heading text-2xl font-medium">
                {t('navigation.browse', 'Browse')}
            </h1>
            <SidebarGroups
                {...props}
                cards
                location={location}
                handleNavClick={(path, title) =>
                    navigate(path, { state: { title } })
                }
            />
        </div>
    );
};

export default BrowsePage;
