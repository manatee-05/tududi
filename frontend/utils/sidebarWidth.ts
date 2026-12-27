export const SIDEBAR_DEFAULT_PX = 240;
export const SIDEBAR_MIN_PERCENT = 90;
export const SIDEBAR_MAX_PERCENT = 110;
export const SIDEBAR_DEFAULT_PERCENT = 100;

export const clampSidebarPercent = (value: unknown): number => {
    if (typeof value !== 'number' || !Number.isFinite(value)) {
        return SIDEBAR_DEFAULT_PERCENT;
    }
    return Math.min(
        SIDEBAR_MAX_PERCENT,
        Math.max(SIDEBAR_MIN_PERCENT, Math.round(value))
    );
};

export const sidebarPercentToPx = (percent: number): number =>
    (SIDEBAR_DEFAULT_PX * clampSidebarPercent(percent)) / 100;

export const sidebarPxToPercent = (px: number) =>
    clampSidebarPercent((px / SIDEBAR_DEFAULT_PX) * 100);
