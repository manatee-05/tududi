import React from 'react';
import { Skeleton } from './Skeleton';

interface LoadingScreenProps {
    fullScreen?: boolean;
}

// Inside the app layout it must fill its container, not the viewport, or it
// spills past the sidebar and navbar.
const LoadingScreen: React.FC<LoadingScreenProps> = ({
    fullScreen = false,
}) => (
    <div
        className={
            fullScreen
                ? 'h-screen w-full bg-gray-100 dark:bg-gray-900'
                : 'w-full'
        }
    >
        <Skeleton kind="page" />
    </div>
);

export default LoadingScreen;
