import React from 'react';

interface AuthMessageProps {
    tone: 'error' | 'success' | 'info';
    testId?: string;
    children: React.ReactNode;
}

const TONES = {
    error: 'bg-red-50 text-red-700 dark:bg-red-950/50 dark:text-red-300',
    success:
        'bg-green-50 text-green-800 dark:bg-green-950/50 dark:text-green-300',
    info: 'bg-gray-100 text-gray-800 dark:bg-gray-800 dark:text-gray-200',
};

const AuthMessage: React.FC<AuthMessageProps> = ({
    tone,
    testId,
    children,
}) => (
    <div
        role={tone === 'error' ? 'alert' : 'status'}
        className={`mb-4 rounded-lg px-3 py-2.5 text-sm ${TONES[tone]}`}
        data-testid={testId}
    >
        {children}
    </div>
);

export default AuthMessage;
