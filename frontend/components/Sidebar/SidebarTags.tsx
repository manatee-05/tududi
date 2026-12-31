import React, { useEffect } from 'react';
import { Location } from 'react-router-dom';
import { TagIcon } from '@heroicons/react/24/outline';
import { Tag } from '../../entities/Tag';
import { useTranslation } from 'react-i18next';
import { useStore } from '../../store/useStore';
import { createTagUrl } from '../../utils/slugUtils';
import { useSidebarSectionExpanded } from '../../hooks/useSidebarSectionExpanded';
import SidebarSection, { SidebarList, SidebarRow } from './SidebarSection';

interface SidebarTagsProps {
    handleNavClick: (path: string, title: string, icon: JSX.Element) => void;
    location: Location;
    isDarkMode: boolean;
    openTagModal: (tag: Tag | null) => void;
    tags: Tag[];
}

const SidebarTags: React.FC<SidebarTagsProps> = ({
    handleNavClick,
    location,
    openTagModal,
}) => {
    const { t } = useTranslation();
    const [isExpanded, setIsExpanded] = useSidebarSectionExpanded('tags');

    const tags = useStore((state) => state.tagsStore.tags);
    const hasLoaded = useStore((state) => state.tagsStore.hasLoaded);
    const loadTags = useStore((state) => state.tagsStore.loadTags);

    useEffect(() => {
        if (!hasLoaded) {
            loadTags();
        }
    }, [hasLoaded, loadTags]);

    const isActive = (path: string) => location.pathname === path;

    const getTagPath = (tag: Tag) => {
        try {
            return createTagUrl(tag);
        } catch {
            return '/tags';
        }
    };

    const navigate = (tag: Tag) =>
        handleNavClick(
            getTagPath(tag),
            tag.name,
            <TagIcon className="h-4 w-4 mr-2" />
        );

    return (
        <SidebarSection
            label={t('sidebar.tags')}
            Icon={TagIcon}
            active={isActive('/tags')}
            count={tags.length}
            onOpen={() =>
                handleNavClick(
                    '/tags',
                    t('sidebar.tags'),
                    <TagIcon className="h-4 w-4 mr-2" />
                )
            }
            addLabel={t('tags.addTag', 'Add Tag')}
            onAdd={() => openTagModal(null)}
            canExpand={tags.length > 0}
            expanded={isExpanded}
            onToggle={() => setIsExpanded((v) => !v)}
        >
            <SidebarList>
                {tags.map((tag) => (
                    <SidebarRow
                        key={tag.uid || tag.id}
                        label={tag.name}
                        active={isActive(getTagPath(tag))}
                        onClick={() => navigate(tag)}
                    />
                ))}
            </SidebarList>
        </SidebarSection>
    );
};

export default SidebarTags;
