import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import Button from '../Shared/Button';
import Dialog from '../Shared/Dialog';
import { Template, CloneTemplateOptions } from '../../entities/Template';
import { Area } from '../../entities/Area';
import { FORM } from '../../constants/formClasses';

interface TemplateCloneModalProps {
    template: Template;
    areas: Area[];
    onConfirm: (options: CloneTemplateOptions) => void;
    onClose: () => void;
}

const TemplateCloneModal: React.FC<TemplateCloneModalProps> = ({
    template,
    areas,
    onConfirm,
    onClose,
}) => {
    const { t } = useTranslation();
    const [name, setName] = useState(`${template.name} (Copy)`);
    const [startDate, setStartDate] = useState('');
    const [resetStatus, setResetStatus] = useState(true);
    const [areaUid, setAreaUid] = useState('');

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        onConfirm({
            name: name.trim() || `${template.name} (Copy)`,
            startDate: startDate || null,
            area_uid: areaUid || null,
            resetStatus,
        });
    };

    return (
        <Dialog
            title={t('templates.cloneTitle', 'Create project from template')}
            onClose={onClose}
            size="sm"
            showClose
            onSubmit={handleSubmit}
            footer={
                <>
                    <Button variant="secondary" onClick={onClose}>
                        {t('common.cancel', 'Cancel')}
                    </Button>
                    <Button type="submit">
                        {t('templates.createProject', 'Create project')}
                    </Button>
                </>
            }
        >
            <div className="flex flex-col gap-4 pt-1">
                <div>
                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5">
                        {t('templates.newProjectName', 'Project Name')}
                    </label>
                    <input
                        type="text"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        className={`${FORM.input} w-full`}
                        required
                    />
                </div>

                <div>
                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5">
                        {t('templates.area', 'Area')}
                        <span className="ml-1 font-normal text-gray-400 dark:text-gray-500 text-xs">
                            {t('common.optional', '(optional)')}
                        </span>
                    </label>
                    <select
                        value={areaUid}
                        onChange={(e) => setAreaUid(e.target.value)}
                        className={`${FORM.select} w-full`}
                    >
                        <option value="">
                            {t('templates.noArea', 'No area')}
                        </option>
                        {areas.map((area) => (
                            <option key={area.uid} value={area.uid}>
                                {area.name}
                            </option>
                        ))}
                    </select>
                </div>

                <div>
                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5">
                        {t('templates.startDate', 'Start Date')}
                        <span className="ml-1 font-normal text-gray-400 dark:text-gray-500 text-xs">
                            {t(
                                'templates.startDateHint2',
                                'adjusts relative due dates'
                            )}
                        </span>
                    </label>
                    <input
                        type="date"
                        value={startDate}
                        onChange={(e) => setStartDate(e.target.value)}
                        className={`${FORM.input} w-full`}
                    />
                    <p className="text-xs text-gray-400 dark:text-gray-500 mt-1">
                        {t(
                            'templates.startDateHint',
                            'Leave empty to keep original due dates.'
                        )}
                    </p>
                </div>

                <label className="flex items-center gap-3 cursor-pointer">
                    <input
                        type="checkbox"
                        id="resetStatus"
                        checked={resetStatus}
                        onChange={(e) => setResetStatus(e.target.checked)}
                        className="h-4 w-4 text-blue-600 rounded border-gray-300 dark:border-gray-600 focus:ring-blue-500"
                    />
                    <span className="text-sm text-gray-700 dark:text-gray-300">
                        {t(
                            'templates.resetStatus',
                            'Reset all tasks to Not Started'
                        )}
                    </span>
                </label>
            </div>
        </Dialog>
    );
};

export default TemplateCloneModal;
