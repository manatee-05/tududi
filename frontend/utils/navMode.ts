import { useCallback, useEffect, useState } from 'react';

// Which kind of page this is decides whether the sidebar starts open or as a
// rail of icons. Opening or collapsing it by hand is remembered for that kind
// of page, for each person.
export type NavPageType = 'list' | 'editor';
export type NavMode = 'open' | 'rail';

const DEFAULT_MODE: Record<NavPageType, NavMode> = {
    list: 'open',
    editor: 'rail',
};

export const PHONE_MAX_WIDTH = 599;
// Below this there is no room for an open sidebar beside the page.
export const WIDE_MIN_WIDTH = 840;

export const navPageType = (pathname: string): NavPageType =>
    /^\/(notes?|task)\/./.test(pathname) ? 'editor' : 'list';

const storageKey = (person: string, type: NavPageType) =>
    `navMode:${person}:${type}`;

const readOverride = (person: string, type: NavPageType): NavMode | null => {
    const saved = localStorage.getItem(storageKey(person, type));
    return saved === 'open' || saved === 'rail' ? saved : null;
};

export const useNavMode = (pathname: string, person: string) => {
    const type = navPageType(pathname);
    const [isWide, setIsWide] = useState(
        () => window.innerWidth >= WIDE_MIN_WIDTH
    );
    // Changes on every click of the button, so the saved value is read again.
    const [, setChanges] = useState(0);
    const [openWhileNarrow, setOpenWhileNarrow] = useState(false);

    useEffect(() => {
        const onResize = () => setIsWide(window.innerWidth >= WIDE_MIN_WIDTH);
        window.addEventListener('resize', onResize);
        return () => window.removeEventListener('resize', onResize);
    }, []);

    // On a medium screen an opened sidebar closes with the next page.
    useEffect(() => setOpenWhileNarrow(false), [pathname, isWide]);

    const isOpen = isWide
        ? (readOverride(person, type) ?? DEFAULT_MODE[type]) === 'open'
        : openWhileNarrow;

    const setOpen = useCallback(
        (open: boolean) => {
            if (!isWide) {
                setOpenWhileNarrow(open);
                return;
            }
            localStorage.setItem(
                storageKey(person, type),
                open ? 'open' : 'rail'
            );
            setChanges((count) => count + 1);
        },
        [isWide, person, type]
    );

    return { isOpen, setOpen };
};
