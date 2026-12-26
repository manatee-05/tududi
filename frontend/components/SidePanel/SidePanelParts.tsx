import React from 'react';
import { FORM } from '../../constants/formClasses';

export const sidePanelInputClass = `block w-full ${FORM.input}`;

interface SidePanelSectionProps {
    title?: string;
    children: React.ReactNode;
}

export const SidePanelSection: React.FC<SidePanelSectionProps> = ({
    title,
    children,
}) => (
    <section className="space-y-1.5">
        {title && <h3 className={FORM.label}>{title}</h3>}
        {children}
    </section>
);

interface SidePanelFieldProps {
    label: string;
    htmlFor?: string;
    error?: string | null;
    children: React.ReactNode;
}

export const SidePanelField: React.FC<SidePanelFieldProps> = ({
    label,
    htmlFor,
    error,
    children,
}) => (
    <div className="space-y-1.5">
        <label htmlFor={htmlFor} className={FORM.label}>
            {label}
        </label>
        {children}
        {error && (
            <p className="text-xs text-red-600 dark:text-red-400">{error}</p>
        )}
    </div>
);
