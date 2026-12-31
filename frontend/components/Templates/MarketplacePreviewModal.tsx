import React, { useEffect, useState } from 'react';
import { Skeleton } from '../Shared/Skeleton';
import { useTranslation } from 'react-i18next';
import { CheckCircleIcon } from '@heroicons/react/24/outline';
import Button from '../Shared/Button';
import Dialog from '../Shared/Dialog';
import { MarketplaceTemplate } from '../../entities/Template';
import { fetchMarketplaceTemplate } from '../../utils/templatesService';

interface MarketplacePreviewModalProps {
    template: MarketplaceTemplate;
    onClose: () => void;
    onInstall: (template: MarketplaceTemplate) => void;
    installing?: boolean;
}

// Category accents come from the shared palette so a category always gets
// the same hue, the same one it would get anywhere else in tududi.
const MarketplacePreviewModal: React.FC<MarketplacePreviewModalProps> = ({
    template,
    onClose,
    onInstall,
    installing = false,
}) => {
    const { t } = useTranslation();
    const [full, setFull] = useState<MarketplaceTemplate>(template);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        fetchMarketplaceTemplate(template.uid)
            .then(setFull)
            .catch(() => {})
            .finally(() => setLoading(false));
    }, [template.uid]);

    const tasks = full.structure?.tasks || [];

    return (
        <Dialog
            title={full.name}
            description={full.description || undefined}
            onClose={onClose}
            showClose
            footer={
                <>
                    <span className="mr-auto text-xs text-gray-500 dark:text-gray-400">
                        {tasks.length > 0 && (
                            <>
                                {tasks.length}{' '}
                                {t('templates.tasks', 'tasks', {
                                    count: tasks.length,
                                })}
                            </>
                        )}
                        {full.clone_count !== undefined &&
                            full.clone_count > 0 && (
                                <span className="ml-2 text-gray-300 dark:text-gray-600">
                                    &bull;
                                </span>
                            )}
                        {full.clone_count !== undefined &&
                            full.clone_count > 0 && (
                                <span className="ml-2">
                                    {full.clone_count}{' '}
                                    {t('templates.uses', 'uses')}
                                </span>
                            )}
                    </span>
                    <Button
                        onClick={() => onInstall(full)}
                        disabled={installing}
                    >
                        {installing
                            ? t(
                                  'templates.marketplace.installing',
                                  'Installing…'
                              )
                            : t(
                                  'templates.marketplace.install',
                                  'Install Template'
                              )}
                    </Button>
                </>
            }
        >
            <div className="flex items-center gap-2 mb-4 flex-wrap">
                {full.category && (
                    <span className="text-xs bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300 px-2 py-0.5 rounded-full font-medium">
                        {full.category}
                    </span>
                )}
                <span
                    className={`text-xs px-2 py-0.5 rounded-full font-medium ${full.is_free ? 'bg-green-100 dark:bg-green-900/50 text-green-700 dark:text-green-300' : 'bg-amber-100 dark:bg-amber-900/50 text-amber-700 dark:text-amber-300'}`}
                >
                    {full.is_free
                        ? t('templates.marketplace.free', 'Free')
                        : t('templates.marketplace.paid', 'Paid')}
                </span>
            </div>
            <h3 className="mb-1 font-medium text-gray-900 dark:text-gray-100">
                {t('templates.taskList', 'Tasks')}
                {!loading && tasks.length > 0 && (
                    <span className="ml-1.5 font-normal text-gray-500 dark:text-gray-400">
                        ({tasks.length})
                    </span>
                )}
            </h3>

            {loading ? (
                <Skeleton kind="lines" />
            ) : tasks.length === 0 ? (
                <p className="text-sm text-gray-400 dark:text-gray-500 text-center py-6">
                    {t('templates.noTasks', 'No tasks in this template')}
                </p>
            ) : (
                <div className="flex flex-col gap-1">
                    {tasks.map((task, i) => (
                        <div key={i}>
                            <div className="flex items-start gap-2.5 py-1.5">
                                <CheckCircleIcon className="h-4 w-4 text-gray-300 dark:text-gray-600 flex-shrink-0 mt-0.5" />
                                <span className="text-sm text-gray-700 dark:text-gray-300">
                                    {task.name}
                                </span>
                            </div>
                            {(task.subtasks || []).length > 0 && (
                                <div className="ml-6 pl-3 border-l-2 border-gray-100 dark:border-gray-700 mb-1">
                                    {(task.subtasks || []).map((sub, si) => (
                                        <div
                                            key={si}
                                            className="flex items-start gap-2 py-1"
                                        >
                                            <span className="text-xs text-gray-500 dark:text-gray-400">
                                                {sub.name}
                                            </span>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    ))}
                </div>
            )}
        </Dialog>
    );
};

export default MarketplacePreviewModal;
