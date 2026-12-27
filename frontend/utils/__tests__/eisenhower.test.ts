import {
    changesForQuadrant,
    DEFAULT_EISENHOWER,
    EisenhowerSettings,
    QUADRANT_KEYS,
    quadrantOf,
} from '../eisenhower';

const TODAY = '2026-12-31';
const tag = (name: string) => ({ name });

const byDate: EisenhowerSettings = {
    quadrants: {},
    urgent: { tags: [], due_within_days: 2 },
    important: { tags: ['Exam'], min_priority: null },
};
const both: EisenhowerSettings = {
    quadrants: {},
    urgent: { tags: ['asap', 'urgent'], due_within_days: 1 },
    important: { tags: ['exam'], min_priority: 2 },
};

describe('quadrantOf', () => {
    it.each([
        [{ priority: 1, tags: [tag('Urgent')] }, 'do_now'],
        [{ priority: 2 }, 'schedule'],
        [{ priority: 0, tags: [tag('urgent')] }, 'delegate'],
        [{ priority: null, due_date: '2020-01-01' }, 'eliminate'],
    ])('keeps the original rules by default: %j is %s', (task, expected) => {
        expect(quadrantOf(task, DEFAULT_EISENHOWER, TODAY)).toBe(expected);
    });

    it('counts overdue and nearby due dates, across a year end', () => {
        const at = (due_date: string) =>
            quadrantOf({ due_date }, byDate, TODAY);
        expect(at('2026-11-01')).toBe('delegate');
        expect(at('2027-01-02')).toBe('delegate');
        expect(at('2027-01-03')).toBe('eliminate');
    });
});

describe('changesForQuadrant', () => {
    it.each([
        ['default', DEFAULT_EISENHOWER],
        ['by date', byDate],
        ['both', both],
    ])('puts a new task in each category (%s rules)', (_name, settings) => {
        QUADRANT_KEYS.forEach((key) => {
            const { changes } = changesForQuadrant({}, key, settings, TODAY);
            expect(quadrantOf(changes!, settings, TODAY)).toBe(key);
        });
    });

    it('moves a task between any two categories and keeps its other tags', () => {
        QUADRANT_KEYS.forEach((from) => {
            QUADRANT_KEYS.forEach((to) => {
                const start = {
                    tags: [tag('home')],
                    ...{ priority: null },
                };
                const task = {
                    ...start,
                    ...changesForQuadrant(start, from, both, TODAY).changes,
                };
                const moved = {
                    ...task,
                    ...changesForQuadrant(task, to, both, TODAY).changes,
                };
                expect(quadrantOf(moved, both, TODAY)).toBe(to);
                expect(moved.tags).toContainEqual(tag('home'));
            });
        });
    });

    it('leaves the priority alone when only urgency changes', () => {
        expect(
            changesForQuadrant(
                { priority: 2, tags: [] },
                'do_now',
                DEFAULT_EISENHOWER,
                TODAY
            ).changes
        ).toEqual({ tags: [tag('urgent')] });
    });

    it('never changes a due date somebody set', () => {
        expect(
            changesForQuadrant({ due_date: TODAY }, 'eliminate', byDate, TODAY)
        ).toEqual({ blockedBy: 'due_soon' });
        expect(
            changesForQuadrant(
                { due_date: '2027-03-01' },
                'delegate',
                byDate,
                TODAY
            )
        ).toEqual({ blockedBy: 'due_later' });
    });
});
