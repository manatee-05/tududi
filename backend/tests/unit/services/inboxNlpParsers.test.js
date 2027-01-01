const {
    parseDueDate,
    parseRecurrence,
    parsePersonRef,
    parseAreaRefs,
} = require('../../../modules/inbox/nlpParsers');
const {
    processInboxItem,
} = require('../../../modules/inbox/inboxProcessingService');

// Friday 2026-09-25, 13:00 in Athens
const NOW = new Date('2026-09-25T10:00:00Z');
const options = { referenceDate: NOW, timezone: 'Europe/Athens' };

describe('inbox natural-language parsing', () => {
    beforeAll(() => {
        jest.useFakeTimers({ now: NOW, doNotFake: ['nextTick'] });
    });

    afterAll(() => {
        jest.useRealTimers();
    });

    describe('parseDueDate', () => {
        it.each([
            ['Call plumber tomorrow', '2026-09-26', 'tomorrow'],
            ['Submit form today', '2026-09-25', 'today'],
            ['Book table next fri', '2026-10-02', 'next fri'],
            ['Follow up in 3 days', '2026-09-28', 'in 3 days'],
            ['Renew passport Oct 12', '2026-10-12', 'Oct 12'],
            ['Pay invoice on monday', '2026-09-28', 'on monday'],
        ])('parses "%s"', (text, date, phrase) => {
            const result = parseDueDate(text, options);
            expect(result).toMatchObject({ date, text: phrase });
            expect(result.cuts).toHaveLength(1);
        });

        it.each([
            'I may call later',
            'Buy 3 apples',
            'Walk in the sun',
            'Email me@example.com',
            '#tomorrow is a tag',
            '+"Tomorrow Project" stuff',
            'Read https://example.com/2026/10/12/post',
            'Plan the march',
        ])('ignores "%s"', (text) => {
            expect(parseDueDate(text, options)).toBeNull();
        });

        it('takes the time with the phrase', () => {
            expect(
                parseDueDate('Dentist tomorrow at 3pm', options)
            ).toMatchObject({
                date: '2026-09-26',
                time: '15:00',
                text: 'tomorrow at 3pm',
            });
        });

        it.each([
            ['Pay water meter until next thursday', 'until next thursday'],
            ['Send report by friday', 'by friday'],
            ['Taxes due by Oct 12', 'due by Oct 12'],
            ['Renew card before tomorrow', 'before tomorrow'],
        ])('takes the lead word with the phrase in "%s"', (text, phrase) => {
            const result = parseDueDate(text, options);
            expect(result.text).toBe(phrase);
            expect(text.slice(result.index)).toBe(phrase);
        });

        it('takes the lead word with a phrase that has a time', () => {
            const result = parseDueDate(
                'Call back by tomorrow at 3pm',
                options
            );
            expect(result.text).toBe('by tomorrow at 3pm');
        });

        it('returns no time for a date-only phrase', () => {
            const result = parseDueDate('Dentist tomorrow', options);
            expect(result.time).toBeNull();
        });

        it('uses the user timezone for "today"', () => {
            const lateEvening = new Date('2026-09-25T22:30:00Z');
            expect(
                parseDueDate('Call today', {
                    referenceDate: lateEvening,
                    timezone: 'Europe/Athens',
                }).date
            ).toBe('2026-09-26');
            expect(
                parseDueDate('Call today', {
                    referenceDate: lateEvening,
                    timezone: 'UTC',
                }).date
            ).toBe('2026-09-25');
        });

        it('resolves relative dates against the reference date', () => {
            const captured = new Date('2026-09-20T09:00:00Z');
            expect(
                parseDueDate('Call tomorrow', {
                    referenceDate: captured,
                    timezone: 'UTC',
                }).date
            ).toBe('2026-09-21');
        });
    });

    describe('dates and times leave the title', () => {
        const read = (text, extra) => {
            const result = processInboxItem(text, { ...options, ...extra });
            return [
                result.cleaned_content,
                result.parsed_due_date,
                result.parsed_due_time,
            ];
        };

        it.each([
            [
                'Call the dentist tomorrow at 3pm',
                'Call the dentist',
                '2026-09-26',
                '15:00',
            ],
            // The time may sit apart from the date
            ['tomorrow call mom at 3pm', 'call mom', '2026-09-26', '15:00'],
            ['standup tomorrow @ 9:15', 'standup', '2026-09-26', '09:15'],
            // A time alone is the next time the clock shows it (now: 13:00)
            ['Call mom at 3pm', 'Call mom', '2026-09-25', '15:00'],
            ['Call mom at 9am', 'Call mom', '2026-09-26', '09:00'],
            ['Check oven in 2 hours', 'Check oven', '2026-09-25', '15:00'],
            ['Lunch at noon friday', 'Lunch', '2026-10-02', '12:00'],
            // Bare hours on a 12-hour clock
            ['Pick up kids at 3', 'Pick up kids', '2026-09-25', '15:00'],
            ['friday at 5 pay bill', 'pay bill', '2026-09-25', '17:00'],
            ['Gym today at 8', 'Gym', '2026-09-25', '20:00'],
            ['Gym tomorrow at 8', 'Gym', '2026-09-26', '08:00'],
            ['Gym tomorrow morning at 6', 'Gym', '2026-09-26', '06:00'],
            // What the phrase leaves behind goes too
            ['Call mom (tomorrow at 3pm)', 'Call mom', '2026-09-26', '15:00'],
            ['Call mom, tomorrow at 3pm', 'Call mom', '2026-09-26', '15:00'],
            ['Call mom tomorrow at 3pm.', 'Call mom.', '2026-09-26', '15:00'],
            ['tomorrow: call mom', 'call mom', '2026-09-26', null],
            ['Book a table for friday', 'Book a table', '2026-10-02', null],
            // A due date has no end, so a range stays
            ['Meeting 3-4pm tomorrow', 'Meeting 3-4pm', '2026-09-26', '15:00'],
            ['Oct 5 to 7 trip', 'Oct 5 to 7 trip', '2026-10-05', null],
        ])('reads "%s"', (text, title, date, time) => {
            expect(read(text)).toEqual([title, date, time]);
        });

        it.each([
            'Look at 5 apartments',
            'Fix 5 min timer',
            'Write 3 days report',
            'Read Midnight Library',
            "Prepare tomorrow's agenda",
            'Do it now',
        ])('leaves "%s" alone', (text) => {
            expect(read(text)).toEqual([text, null, null]);
        });

        it('keeps numbers that are not times next to a date', () => {
            expect(read('Look at 5 apartments tomorrow')).toEqual([
                'Look at 5 apartments',
                '2026-09-26',
                null,
            ]);
        });

        it('reads a bare hour as written on a 24-hour clock', () => {
            expect(read('Call tomorrow at 3', { timeFormat: '24' })).toEqual([
                'Call',
                '2026-09-26',
                '03:00',
            ]);
        });

        it('reads 12/10 in the order the user writes dates', () => {
            expect(read('Pay 12/10')[1]).toBe('2026-12-10');
            expect(read('Pay 12/10', { dayFirst: true })[1]).toBe('2026-10-12');
        });

        it('leaves ignored phrases in the title and still reads the rest', () => {
            expect(
                read('Plan Sunday dinner tomorrow at 6pm', {
                    ignoreDatePhrases: ['sunday'],
                })
            ).toEqual(['Plan Sunday dinner', '2026-09-26', '18:00']);
        });

        it('reports each phrase it found', () => {
            expect(
                processInboxItem('tomorrow call mom at 3pm', options)
                    .parsed_date_phrases
            ).toEqual(['tomorrow', 'at 3pm']);
        });

        it.each([
            ['Gym every monday at 7am', 'Gym', '2026-09-28', '07:00'],
            ['Journal daily at 6pm', 'Journal', '2026-09-25', '18:00'],
            // 9:00 has passed today
            ['Journal every day at 9am', 'Journal', '2026-09-26', '09:00'],
            ['Review every friday at 9am', 'Review', '2026-10-02', '09:00'],
        ])('reads the time of the repeat "%s"', (text, title, date, time) => {
            expect(read(text)).toEqual([title, date, time]);
            expect(
                processInboxItem(text, options).parsed_recurrence
            ).not.toBeNull();
        });
    });

    describe('parseRecurrence', () => {
        it.each([
            [
                'Journal every day',
                { recurrence_type: 'daily', recurrence_interval: 1 },
                '2026-09-25',
            ],
            [
                'Water plants every 3 days',
                { recurrence_type: 'daily', recurrence_interval: 3 },
                '2026-09-25',
            ],
            [
                'Call mom every other week',
                { recurrence_type: 'weekly', recurrence_interval: 2 },
                '2026-09-25',
            ],
            [
                'Standup every weekday',
                {
                    recurrence_type: 'weekly',
                    recurrence_weekdays: [1, 2, 3, 4, 5],
                },
                '2026-09-28',
            ],
            [
                'Gym every mon, wed and fri',
                { recurrence_type: 'weekly', recurrence_weekdays: [1, 3, 5] },
                '2026-09-28',
            ],
            [
                'Pay rent every month on the 1st',
                { recurrence_type: 'monthly', recurrence_month_day: 1 },
                '2026-10-01',
            ],
            [
                'Review every last friday',
                {
                    recurrence_type: 'monthly_weekday',
                    recurrence_weekday: 5,
                    recurrence_week_of_month: 5,
                },
                '2026-09-25',
            ],
            [
                'Invoice every first monday',
                {
                    recurrence_type: 'monthly_weekday',
                    recurrence_weekday: 1,
                    recurrence_week_of_month: 1,
                },
                '2026-10-05',
            ],
            [
                'Report every last day of the month',
                { recurrence_type: 'monthly_last_day' },
                '2026-09-30',
            ],
            [
                'Journal daily',
                { recurrence_type: 'daily', recurrence_interval: 1 },
                '2026-09-25',
            ],
        ])('parses "%s"', (text, recurrence, date) => {
            const result = parseRecurrence(text, options);
            expect(result.recurrence).toMatchObject(recurrence);
            expect(result.date).toBe(date);
        });

        it('leaves "weekly" alone inside a title', () => {
            expect(parseRecurrence('Write weekly report', options)).toBeNull();
        });
    });

    describe('parsePersonRef', () => {
        it('parses a single-word name', () => {
            expect(parsePersonRef('Call @Maria about it')).toEqual({
                name: 'Maria',
                text: '@Maria',
                index: 5,
            });
        });

        it('parses a quoted full name', () => {
            expect(parsePersonRef('Meet @"Anna Smith" soon')).toMatchObject({
                name: 'Anna Smith',
                text: '@"Anna Smith"',
            });
        });

        it('drops trailing punctuation', () => {
            expect(parsePersonRef('Ask @Maria, then leave').name).toBe('Maria');
        });

        it('stays fast on a long run of punctuation inside the name', () => {
            const text = `@a${'!'.repeat(200000)}b`;
            const started = Date.now();
            const ref = parsePersonRef(text);
            expect(Date.now() - started).toBeLessThan(1000);
            expect(ref.name).toBe(text.slice(1));
        });

        it('ignores email addresses', () => {
            expect(parsePersonRef('Email bob@example.com')).toBeNull();
        });

        it('reads an escaped quote in a quoted name', () => {
            expect(
                parsePersonRef('Call @"Ann \\"Jo\\" Lee" today')
            ).toMatchObject({
                name: 'Ann "Jo" Lee',
                text: '@"Ann \\"Jo\\" Lee"',
            });
        });
    });

    describe('parseAreaRefs', () => {
        it('reads an escaped quote in a quoted area name', () => {
            expect(
                parseAreaRefs('Pack ~"Mom\'s \\"big\\" move" boxes')
            ).toEqual([
                {
                    name: 'Mom\'s "big" move',
                    text: '~"Mom\'s \\"big\\" move"',
                    index: 5,
                },
            ]);
        });
    });

    describe('processInboxItem', () => {
        it('strips the date and suggests a task', () => {
            const result = processInboxItem(
                'Call plumber tomorrow #home',
                options
            );
            expect(result).toMatchObject({
                cleaned_content: 'Call plumber',
                parsed_due_date: '2026-09-26',
                parsed_date_text: 'tomorrow',
                parsed_recurrence: null,
                suggested_type: 'task',
                suggested_reason: 'date_detected',
            });
        });

        it('finds no date inside a project name with an escaped quote', () => {
            const result = processInboxItem(
                '+"Q4 \\" Friday plan" call bob',
                options
            );
            expect(result.parsed_projects).toEqual(['Q4 " Friday plan']);
            expect(result.parsed_due_date).toBeNull();
        });

        it('leaves no dangling "until" in the title', () => {
            const result = processInboxItem(
                'Visit plumbers office to pay for water meter until next thursday',
                options
            );
            expect(result.cleaned_content).toBe(
                'Visit plumbers office to pay for water meter'
            );
            expect(result.parsed_due_date).toBe('2026-10-01');
        });

        it('returns recurrence with its first due date', () => {
            const result = processInboxItem(
                'Pay rent every month on the 1st +Home',
                options
            );
            expect(result.cleaned_content).toBe('Pay rent');
            expect(result.parsed_due_date).toBe('2026-10-01');
            expect(result.parsed_recurrence).toMatchObject({
                recurrence_type: 'monthly',
                recurrence_month_day: 1,
            });
        });

        it('skips dates when parseDates is false', () => {
            const result = processInboxItem('Call plumber tomorrow', {
                ...options,
                parseDates: false,
            });
            expect(result.parsed_due_date).toBeNull();
            expect(result.cleaned_content).toBe('Call plumber tomorrow');
            expect(result.suggested_type).toBeNull();
        });

        it('keeps an unresolved @person in the title', () => {
            const result = processInboxItem('Call @nobody', options);
            expect(result.parsed_person).toBe('nobody');
            expect(result.cleaned_content).toBe('Call @nobody');
            expect(result.suggested_type).toBeNull();
        });

        it('strips a resolved @person and suggests a task', () => {
            const result = processInboxItem('Call @"Anna Smith" +Home', {
                ...options,
                personResolved: true,
            });
            expect(result.cleaned_content).toBe('Call');
            expect(result.parsed_projects).toEqual(['Home']);
            expect(result.suggested_reason).toBe('person_detected');
        });

        it('still treats a URL with a date as a bookmark candidate', () => {
            const result = processInboxItem(
                'https://example.com read tomorrow',
                options
            );
            expect(result.suggested_reason).toBe('url_detected');
        });
    });
});
