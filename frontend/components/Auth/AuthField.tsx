import React from 'react';
import { FORM } from '../../constants/formClasses';

interface AuthFieldProps extends React.InputHTMLAttributes<HTMLInputElement> {
    id: string;
    label: string;
    'data-testid'?: string;
}

// A labelled field on a signed-out page. The text is 16px so that phones do
// not zoom in when the field is focused.
const AuthField: React.FC<AuthFieldProps> = ({
    id,
    label,
    className = '',
    ...input
}) => (
    <div className="mb-4">
        <label htmlFor={id} className={`mb-1.5 ${FORM.label}`}>
            {label}
        </label>
        <input
            id={id}
            {...input}
            className={`${FORM.input} h-11 w-full !text-base ${className}`}
        />
    </div>
);

export const AUTH_BUTTON =
    'flex h-11 w-full items-center justify-center gap-2.5 rounded-lg px-4 text-[15px] font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-gray-900 disabled:cursor-not-allowed disabled:opacity-60';
export const AUTH_PRIMARY = `${AUTH_BUTTON} bg-blue-600 text-white hover:bg-blue-700`;
export const AUTH_SECONDARY = `${AUTH_BUTTON} border border-gray-300 text-gray-900 hover:bg-gray-50 dark:border-gray-600 dark:text-gray-100 dark:hover:bg-gray-800`;
export const AUTH_LINK =
    'rounded text-sm font-medium text-blue-600 dark:text-blue-400 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500';

export default AuthField;
