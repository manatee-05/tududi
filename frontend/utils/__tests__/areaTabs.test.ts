import { sanitizeAreaTabOrder } from '../areaTabs';

jest.mock('../profileService', () => ({ updateUiSettings: jest.fn() }));

describe('sanitizeAreaTabOrder', () => {
    it.each([
        ['nothing saved', undefined],
        ['a value that is not a list', 'tasks'],
    ])('gives the default order for %s', (_name, raw) => {
        expect(sanitizeAreaTabOrder(raw)).toEqual([
            'projects',
            'goals',
            'tasks',
            'timeline',
        ]);
    });

    it('drops unknown and repeated tabs and adds the missing ones', () => {
        expect(
            sanitizeAreaTabOrder(['tasks', 'notes', 'tasks', 'projects'])
        ).toEqual(['tasks', 'projects', 'goals', 'timeline']);
    });
});
