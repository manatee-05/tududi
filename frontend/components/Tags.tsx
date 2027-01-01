import React, { useState, useEffect } from 'react';
import { PlusIcon } from '@heroicons/react/24/outline';
import BlankSlate from './Shared/BlankSlate';
import { useToast } from './Shared/ToastContext';
import LoadError from './Shared/LoadError';
import { Skeleton } from './Shared/Skeleton';
import { useTranslation } from 'react-i18next';
import { MagnifyingGlassIcon } from '@heroicons/react/24/outline';
import ConfirmDialog from './Shared/ConfirmDialog';
import NewItemButton from './Shared/NewItemButton';
import TagModal from './Tag/TagModal';
import TagRow from './Tag/TagRow';
import { TASK_SHEET_CLASS } from './Task/taskSheet';
import { Tag } from '../entities/Tag';
import {
    deleteTag as apiDeleteTag,
    createTag,
    updateTag,
} from '../utils/tagsService';
import { useStore } from '../store/useStore';

const Tags: React.FC = () => {
    const { t } = useTranslation();
    const { showErrorToast } = useToast();
    const {
        tagsStore: { tags, setTags, isLoading, isError, hasLoaded, loadTags },
    } = useStore();

    const [isConfirmDialogOpen, setIsConfirmDialogOpen] =
        useState<boolean>(false);
    const [tagToDelete, setTagToDelete] = useState<Tag | null>(null);
    const [searchQuery, setSearchQuery] = useState<string>('');
    const [isSearchExpanded, setIsSearchExpanded] = useState(false);
    const [isTagModalOpen, setIsTagModalOpen] = useState<boolean>(false);
    const [selectedTag, setSelectedTag] = useState<Tag | null>(null);

    useEffect(() => {
        if (!hasLoaded && !isLoading && !isError) {
            loadTags();
        }
    }, [hasLoaded, isLoading, isError, loadTags]);

    const handleDeleteTag = async () => {
        if (!tagToDelete) return;
        try {
            await apiDeleteTag(tagToDelete.uid!);
            setTags(tags.filter((tag) => tag.uid !== tagToDelete.uid));
            setIsConfirmDialogOpen(false);
            setTagToDelete(null);
        } catch (err) {
            console.error('Failed to delete tag:', err);
            showErrorToast(
                t('errors.notDeleted', "Couldn't delete it. Try again."),
                err
            );
        }
    };

    const handleEditTag = (tag: Tag) => {
        setSelectedTag(tag);
        setIsTagModalOpen(true);
    };

    const handleNewTag = () => {
        setSelectedTag(null);
        setIsTagModalOpen(true);
    };

    const handleSaveTag = async (tagData: Tag) => {
        try {
            if (tagData.uid) {
                await updateTag(tagData.uid, tagData);
                setTags(
                    tags.map((tag) =>
                        tag.uid === tagData.uid ? { ...tag, ...tagData } : tag
                    )
                );
            } else {
                const newTag = await createTag(tagData);
                setTags([...tags, newTag]);
            }
            setIsTagModalOpen(false);
            setSelectedTag(null);
        } catch (error) {
            console.error('Error saving tag:', error);
            throw error;
        }
    };

    const openConfirmDialog = (tag: Tag) => {
        setTagToDelete(tag);
        setIsConfirmDialogOpen(true);
    };

    const closeConfirmDialog = () => {
        setIsConfirmDialogOpen(false);
        setTagToDelete(null);
    };

    const filteredTags = tags.filter((tag) =>
        tag.name.toLowerCase().includes(searchQuery.toLowerCase())
    );

    const groupedTags = filteredTags.reduce(
        (groups, tag) => {
            const firstLetter = tag.name.charAt(0).toUpperCase();
            if (!groups[firstLetter]) {
                groups[firstLetter] = [];
            }
            groups[firstLetter].push(tag);
            return groups;
        },
        {} as Record<string, typeof tags>
    );

    const sortedGroupKeys = Object.keys(groupedTags).sort();
    sortedGroupKeys.forEach((letter) => {
        groupedTags[letter].sort((a, b) =>
            a.name.toLowerCase().localeCompare(b.name.toLowerCase())
        );
    });

    if (isLoading) {
        return <Skeleton kind="cards" page />;
    }

    if (isError) {
        return (
            <div className="mx-auto w-full max-w-7xl px-4 py-4 sm:px-6 lg:px-8">
                <LoadError>
                    {t(
                        'tags.errorLoadingTags',
                        "Couldn't load tags. Try again."
                    )}
                </LoadError>
            </div>
        );
    }

    return (
        <div className="w-full px-4 sm:px-6 lg:px-8 pt-4 pb-8">
            <div className="w-full max-w-7xl mx-auto">
                {/* Header */}
                <div className="flex items-center justify-between gap-2 mb-8">
                    <h2 className="text-2xl font-normal">
                        {t('tags.title', 'Tags')}
                    </h2>
                    <div className="flex items-center gap-2">
                        <button
                            type="button"
                            onClick={() =>
                                setIsSearchExpanded(!isSearchExpanded)
                            }
                            className={`hit-area flex items-center transition-all duration-300 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-inset rounded-lg p-2 ${
                                isSearchExpanded
                                    ? 'bg-blue-50/70 dark:bg-blue-900/20'
                                    : 'bg-gray-100 dark:bg-gray-800 hover:bg-gray-200 dark:hover:bg-gray-700'
                            }`}
                            aria-expanded={isSearchExpanded}
                            aria-label={
                                isSearchExpanded
                                    ? t(
                                          'common.hideSearch',
                                          'Collapse Search Panel'
                                      )
                                    : t(
                                          'common.showSearch',
                                          'Show Search Input'
                                      )
                            }
                        >
                            <MagnifyingGlassIcon className="h-5 w-5 text-gray-600 dark:text-gray-200" />
                        </button>
                        <NewItemButton
                            label={t('tags.new', 'New Tag')}
                            onClick={handleNewTag}
                            testId="new-tag-button"
                        />
                    </div>
                </div>

                {/* Collapsible search */}
                <div
                    className={`transition-all duration-300 ease-in-out ${
                        isSearchExpanded
                            ? 'max-h-24 opacity-100 mb-4'
                            : 'max-h-0 opacity-0 mb-0'
                    } overflow-hidden`}
                >
                    <div className="flex items-center bg-white dark:bg-gray-800 border border-gray-300 dark:border-gray-700 rounded-md shadow-sm px-4 py-3 focus-within:border-blue-500 focus-within:ring-1 focus-within:ring-blue-500">
                        <MagnifyingGlassIcon className="h-5 w-5 text-gray-600 dark:text-gray-400 mr-2" />
                        <input
                            type="text"
                            placeholder={t(
                                'tags.searchPlaceholder',
                                'Search tags'
                            )}
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            className="w-full bg-transparent border-none focus:ring-0 focus:outline-none dark:text-white"
                        />
                    </div>
                </div>

                {/* Tags grid, grouped alphabetically */}
                {filteredTags.length === 0 ? (
                    searchQuery.trim() ? (
                        <BlankSlate
                            title={t('tags.noTagsFound', 'No Tags Found')}
                            hint={t(
                                'tags.noTagsFoundHint',
                                'Try a different search.'
                            )}
                        />
                    ) : (
                        <BlankSlate
                            title={t('tags.noTagsYet', 'No Tags')}
                            hint={t(
                                'tags.blankSlateHint',
                                'A tag groups tasks, notes and projects from anywhere, like errands or reading.'
                            )}
                            actions={[
                                {
                                    label: t('tags.newTag', 'New Tag'),
                                    icon: PlusIcon,
                                    onClick: handleNewTag,
                                },
                            ]}
                        />
                    )
                ) : (
                    <div className="space-y-8">
                        {sortedGroupKeys.map((letter) => (
                            <div key={letter}>
                                <h3 className="text-xs font-medium text-gray-400 dark:text-gray-500 mb-3">
                                    {letter}
                                </h3>

                                <div
                                    className={`task-list-container overflow-visible ${TASK_SHEET_CLASS} task-sheet-rails`}
                                >
                                    {groupedTags[letter].map((tag) => (
                                        <div key={tag.uid || tag.id}>
                                            <TagRow
                                                tag={tag}
                                                onEdit={handleEditTag}
                                                onDelete={openConfirmDialog}
                                            />
                                        </div>
                                    ))}
                                </div>
                            </div>
                        ))}
                    </div>
                )}

                {/* TagModal */}
                {isTagModalOpen && (
                    <TagModal
                        isOpen={isTagModalOpen}
                        onClose={() => {
                            setIsTagModalOpen(false);
                            setSelectedTag(null);
                        }}
                        onSave={handleSaveTag}
                        onDelete={async (tagUid) => {
                            try {
                                await apiDeleteTag(tagUid);
                                setTags(
                                    tags.filter((tag) => tag.uid !== tagUid)
                                );
                                setIsTagModalOpen(false);
                                setSelectedTag(null);
                            } catch (error) {
                                console.error('Error deleting tag:', error);
                                showErrorToast(
                                    t(
                                        'errors.notDeleted',
                                        "Couldn't delete it. Try again."
                                    ),
                                    error
                                );
                            }
                        }}
                        tag={selectedTag}
                    />
                )}

                {/* ConfirmDialog */}
                {isConfirmDialogOpen && tagToDelete && (
                    <ConfirmDialog
                        title={t(
                            'modals.deleteTag.title',
                            'Delete {{tagName}}?',
                            { tagName: tagToDelete.name }
                        )}
                        message={t(
                            'modals.deleteTag.message',
                            "It comes off every task, note and project that has it. This can't be undone.",
                            { tagName: tagToDelete.name }
                        )}
                        confirmButtonText={t('confirm.deleteTag', 'Delete Tag')}
                        keepButtonText={t('confirm.keepTag', 'Keep Tag')}
                        onConfirm={handleDeleteTag}
                        onCancel={closeConfirmDialog}
                    />
                )}
            </div>
        </div>
    );
};

export default Tags;
