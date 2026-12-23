import React, { useEffect, useState } from 'react';
import { getAssetPath } from '../../config/paths';
import AuthFooter from './AuthFooter';

interface AuthPageShellProps {
    title: string;
    titleTestId?: string;
    children: React.ReactNode;
}

// The app's mark, drawn large behind the card and cut off by the page edge.
const BackgroundMark: React.FC = () => (
    <svg
        viewBox="0 0 80 80"
        aria-hidden="true"
        className="pointer-events-none absolute left-[58%] top-[36%] hidden w-[56vw] max-w-[1000px] md:block"
    >
        <rect
            x="4.8"
            y="4.8"
            width="70.4"
            height="70.4"
            rx="16"
            fill="none"
            strokeWidth="9.6"
            className="stroke-gray-200 dark:stroke-gray-900"
        />
        <circle cx="40" cy="40" r="16" className="fill-brand" />
    </svg>
);

// The frame of every signed-out page: sign in, register, password reset and
// sign-in links. The credit and policy links stay at the bottom of the page.
const AuthPageShell: React.FC<AuthPageShellProps> = ({
    title,
    titleTestId,
    children,
}) => {
    const [isDarkMode] = useState<boolean>(() => {
        const storedPreference = localStorage.getItem('isDarkMode');
        return storedPreference !== null
            ? storedPreference === 'true'
            : window.matchMedia('(prefers-color-scheme: dark)').matches;
    });

    useEffect(() => {
        document.documentElement.classList.toggle('dark', isDarkMode);
    }, [isDarkMode]);

    return (
        <div className="relative isolate flex min-h-screen flex-col overflow-hidden bg-gray-100 px-4 dark:bg-gray-800">
            <BackgroundMark />
            <main className="relative flex flex-1 items-center justify-center py-10">
                <div className="w-full max-w-[400px] rounded-2xl bg-white p-6 shadow-lg sm:p-9 dark:bg-gray-900">
                    <img
                        src={getAssetPath(
                            isDarkMode
                                ? 'wide-logo-light.png'
                                : 'wide-logo-dark.png'
                        )}
                        alt="Tasks"
                        className="-ml-1 h-10 w-auto"
                    />
                    <h1
                        className="mb-6 mt-6 text-xl font-semibold text-gray-900 dark:text-white"
                        data-testid={titleTestId}
                    >
                        {title}
                    </h1>
                    {children}
                </div>
            </main>
            <AuthFooter />
        </div>
    );
};

export default AuthPageShell;
