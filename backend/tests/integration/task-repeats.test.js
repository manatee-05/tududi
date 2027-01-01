const request = require('supertest');
const moment = require('moment-timezone');
const app = require('../../app');
const { Task, Area } = require('../../models');
const { createTestUser } = require('../helpers/testUtils');
const {
    completeOccurrence,
} = require('../../modules/tasks/operations/recurring');

const ZONE = 'America/New_York';

describe('GET /api/tasks/repeats', () => {
    let user, agent;
    const today = moment.tz(ZONE).startOf('day');
    const day = (offset) =>
        today.clone().add(offset, 'days').format('YYYY-MM-DD');
    const dueAt = (date) => moment.tz(`${date} 23:59:59`, ZONE).toDate();

    beforeEach(async () => {
        user = await createTestUser({
            email: `repeats_${Date.now()}@example.com`,
            timezone: ZONE,
        });
        agent = request.agent(app);
        await agent
            .post('/api/login')
            .send({ email: user.email, password: 'password123' });
    });

    const make = (extra) =>
        Task.create({
            name: 'Water plants',
            user_id: user.id,
            status: Task.STATUS.NOT_STARTED,
            recurrence_type: 'daily',
            recurrence_interval: 1,
            ...extra,
        });
    const repeatsOf = async (task, from = day(-10), to = day(60)) => {
        const res = await agent.get(`/api/tasks/repeats?from=${from}&to=${to}`);
        expect(res.status).toBe(200);
        return res.body.repeats.find((r) => r.task_uid === task.uid)?.dates;
    };

    it('lists every later day in the range, without creating tasks', async () => {
        const task = await make({ due_date: dueAt(day(1)) });
        expect(await repeatsOf(task, day(0), day(40))).toEqual(
            Array.from({ length: 39 }, (_, i) => day(i + 2))
        );
        expect(await Task.count()).toBe(1);
    });

    it('stops on the end date and includes it', async () => {
        const task = await make({
            due_date: dueAt(day(1)),
            recurrence_end_date: new Date(`${day(4)}T00:00:00Z`),
        });
        expect(await repeatsOf(task)).toEqual([day(2), day(3), day(4)]);
    });

    it('matches the days the task moves to as it is completed', async () => {
        const rules = [
            { recurrence_type: 'daily', recurrence_interval: 3 },
            {
                recurrence_type: 'weekly',
                recurrence_weekdays: [1, 3, 5],
            },
            {
                recurrence_type: 'weekly',
                recurrence_interval: 2,
                recurrence_weekday: today.clone().add(1, 'day').day(),
            },
            { recurrence_type: 'monthly', recurrence_month_day: 31 },
            {
                recurrence_type: 'monthly_weekday',
                recurrence_weekday: 4,
                recurrence_week_of_month: 2,
            },
            { recurrence_type: 'monthly_last_day' },
        ];
        for (const rule of rules) {
            const task = await make({ due_date: dueAt(day(1)), ...rule });
            const shown = await repeatsOf(task, day(0), day(95));
            expect(shown.length).toBeGreaterThan(1);
            for (const date of shown) {
                await completeOccurrence(task, {
                    timezone: ZONE,
                    userId: user.id,
                });
                expect(
                    moment.tz(task.due_date, ZONE).format('YYYY-MM-DD')
                ).toBe(date);
            }
        }
    });

    it('keeps the right days for a timed task across a clock change', async () => {
        const task = await make({
            due_date: moment.tz(`${day(1)} 23:30`, ZONE).toDate(),
            due_has_time: true,
        });
        // A hundred days always holds or nears a change; none may be doubled.
        const shown = await repeatsOf(task, day(0), day(100));
        expect(shown).toEqual(Array.from({ length: 99 }, (_, i) => day(i + 2)));
    });

    it('keeps the rhythm of a late task and leaves out days gone by', async () => {
        const task = await make({
            due_date: dueAt(day(-4)),
            recurrence_interval: 3,
        });
        expect(await repeatsOf(task, day(-10), day(8))).toEqual([
            day(2),
            day(5),
            day(8),
        ]);
    });

    it('counts a late completion-based task from today', async () => {
        const task = await make({
            due_date: dueAt(day(-4)),
            recurrence_interval: 3,
            completion_based: true,
        });
        expect(await repeatsOf(task, day(-10), day(6))).toEqual([
            day(3),
            day(6),
        ]);
    });

    it('works out a range far from the due date', async () => {
        const task = await make({
            due_date: dueAt(day(1)),
            recurrence_interval: 2,
        });
        expect(await repeatsOf(task, day(2000), day(2004))).toEqual([
            day(2001),
            day(2003),
        ]);
    });

    it('leaves out finished, one-off and other areas tasks', async () => {
        const area = await Area.create({ name: 'Home', user_id: user.id });
        const inArea = await make({
            due_date: dueAt(day(1)),
            area_id: area.id,
        });
        await make({ due_date: dueAt(day(1)), status: Task.STATUS.DONE });
        await make({ due_date: dueAt(day(1)), recurrence_type: 'none' });
        await make({ due_date: dueAt(day(1)) });
        const other = await createTestUser({
            email: `other_${Date.now()}@example.com`,
        });
        await make({ due_date: dueAt(day(1)), user_id: other.id });

        const range = `from=${day(0)}&to=${day(5)}`;
        const all = await agent.get(`/api/tasks/repeats?${range}`);
        expect(all.body.repeats).toHaveLength(2);
        const scoped = await agent.get(
            `/api/tasks/repeats?${range}&area_uid=${area.uid}`
        );
        expect(scoped.body.repeats.map((r) => r.task_uid)).toEqual([
            inArea.uid,
        ]);
    });

    it('refuses a range that is missing, backwards or too long', async () => {
        for (const query of [
            '',
            '?from=2026-02-30&to=2026-03-01',
            '?from=2026-03-02&to=2026-03-01',
            '?from=2026-01-01&to=2027-01-01',
        ]) {
            const res = await agent.get(`/api/tasks/repeats${query}`);
            expect(res.status).toBe(400);
        }
    });
});

describe('later_occurrence in the upcoming list', () => {
    const upcoming = async (due) => {
        const user = await createTestUser({
            email: `later_${Date.now()}@example.com`,
            timezone: ZONE,
        });
        const agent = request.agent(app);
        await agent
            .post('/api/login')
            .send({ email: user.email, password: 'password123' });
        await Task.create({
            name: 'Water plants',
            user_id: user.id,
            status: Task.STATUS.NOT_STARTED,
            recurrence_type: 'daily',
            due_date: due,
        });
        const res = await agent.get(
            '/api/tasks?type=upcoming&groupBy=day&maxDays=3'
        );
        expect(res.status).toBe(200);
        return res.body.tasks;
    };
    const inDays = (days) =>
        moment.tz(ZONE).add(days, 'days').endOf('day').toDate();

    it('marks every occurrence but the one due now', async () => {
        const tasks = await upcoming(inDays(1));
        expect(tasks.map((task) => task.later_occurrence)).toEqual([
            false,
            true,
            true,
        ]);
        // Each on its own day, not the day before.
        expect(tasks.map((task) => task.due_date)).toEqual(
            [1, 2, 3].map((days) =>
                moment.tz(ZONE).add(days, 'days').format('YYYY-MM-DD')
            )
        );
    });

    it('marks all of them when the one due now is late', async () => {
        const tasks = await upcoming(inDays(-2));
        expect(tasks.length).toBeGreaterThan(0);
        expect(tasks.every((task) => task.later_occurrence)).toBe(true);
    });
});
