import { act, renderHook } from '@testing-library/react';
import { navPageType, useNavMode } from '../navMode';

const setWidth = (width: number) =>
    Object.defineProperty(window, 'innerWidth', {
        value: width,
        configurable: true,
        writable: true,
    });

const mode = (pathname: string, person = 'a') =>
    renderHook(({ path }) => useNavMode(path, person), {
        initialProps: { path: pathname },
    });

describe('navMode', () => {
    beforeEach(() => {
        localStorage.clear();
        setWidth(1280);
    });
    afterAll(() => setWidth(1024));

    it('treats a single note or task as an editor', () => {
        expect(navPageType('/note/abc')).toBe('editor');
        expect(navPageType('/task/abc')).toBe('editor');
        expect(navPageType('/notes')).toBe('list');
        expect(navPageType('/tasks')).toBe('list');
    });

    it('starts open on lists and collapsed on editors', () => {
        expect(mode('/today').result.current.isOpen).toBe(true);
        expect(mode('/task/abc').result.current.isOpen).toBe(false);
    });

    it('remembers the choice per kind of page and per person', () => {
        const { result, rerender } = mode('/today');
        act(() => result.current.setOpen(false));
        expect(result.current.isOpen).toBe(false);

        rerender({ path: '/projects' });
        expect(result.current.isOpen).toBe(false);
        expect(mode('/today', 'b').result.current.isOpen).toBe(true);
    });

    it('starts collapsed on a medium screen and closes with the next page', () => {
        setWidth(700);
        const { result, rerender } = mode('/today');
        expect(result.current.isOpen).toBe(false);
        act(() => result.current.setOpen(true));
        expect(result.current.isOpen).toBe(true);

        rerender({ path: '/projects' });
        expect(result.current.isOpen).toBe(false);
    });
});
