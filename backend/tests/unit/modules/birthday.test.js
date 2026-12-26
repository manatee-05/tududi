const {
    parse,
    format,
    next,
    ageOn,
    between,
} = require('../../../modules/people/birthday');

describe('birthday', () => {
    it('reads dates with and without a year', () => {
        expect(parse('1990-05-14')).toEqual({ year: 1990, month: 5, day: 14 });
        expect(parse('--02-29')).toEqual({ year: null, month: 2, day: 29 });
        ['1990-13-01', '1991-02-29', '--04-31', '05-14', '', null].forEach(
            (value) => expect(parse(value)).toBeNull()
        );
    });

    it('writes what Google sends, and nothing for an impossible date', () => {
        expect(format({ year: 1990, month: 5, day: 4 })).toBe('1990-05-04');
        expect(format({ month: 5, day: 4 })).toBe('--05-04');
        expect(format({ month: 2, day: 30 })).toBeNull();
    });

    it('finds the next one, today included', () => {
        const birthday = parse('1990-05-14');
        expect(next(birthday, '2026-05-14')).toBe('2026-05-14');
        expect(next(birthday, '2026-05-15')).toBe('2027-05-14');
        expect(ageOn(birthday, '2027-05-14')).toBe(37);
        expect(ageOn(parse('--05-14'), '2027-05-14')).toBeNull();
    });

    it('keeps February 29 on the 28th in other years', () => {
        expect(next(parse('--02-29'), '2027-01-01')).toBe('2027-02-28');
        expect(next(parse('--02-29'), '2028-01-01')).toBe('2028-02-29');
    });

    it('covers a range across the new year, from the day of birth', () => {
        const people = [
            { name: 'Sam', birthday: '1990-01-03' },
            { name: 'Baby', birthday: '2026-12-30' },
            { name: 'Kim', birthday: '--06-01' },
        ];
        expect(
            between(people, '2026-12-20', '2027-01-10').map(
                ({ person, date, age }) => [person.name, date, age]
            )
        ).toEqual([
            ['Sam', '2027-01-03', 37],
            ['Baby', '2026-12-30', null],
        ]);
        expect(between([people[1]], '2025-12-01', '2025-12-31')).toEqual([]);
    });
});
