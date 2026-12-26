const moment = require('moment-timezone');
const request = require('supertest');
const app = require('../../app');
const {
    Area,
    Goal,
    InboxItem,
    Person,
    Project,
    RecurringCompletion,
    Task,
    sequelize,
} = require('../../models');
const { createTestUser } = require('../helpers/testUtils');

const ZONE = 'Pacific/Auckland';

describe('Weekly review', () => {
    let agent, user, today;

    beforeEach(async () => {
        user = await createTestUser({
            email: 'dana@example.com',
            timezone: ZONE,
        });
        agent = request.agent(app);
        await agent
            .post('/api/login')
            .send({ email: 'dana@example.com', password: 'password123' });
        today = moment.tz(ZONE).startOf('day');
    });

    const project = (name, fields = {}) =>
        Project.create({
            name,
            user_id: user.id,
            status: 'in_progress',
            ...fields,
        });
    const task = (name, fields = {}) =>
        Task.create({ name, user_id: user.id, status: 0, ...fields });
    const age = (table, id, days) =>
        sequelize.query(
            `UPDATE ${table} SET updated_at = NOW() - INTERVAL '${days} days' WHERE id = ${id}`
        );
    const review = async () => {
        const res = await agent.get('/api/reports/weekly-review');
        expect(res.status).toBe(200);
        return res.body;
    };

    it('needs a sign-in', async () => {
        const res = await request(app).get('/api/reports/weekly-review');
        expect(res.status).toBe(401);
    });

    it('answers for an account with nothing in it', async () => {
        const body = await review();
        expect(body).toMatchObject({
            last_reviewed_at: null,
            done_count: 0,
            inbox: { count: 0, items: [] },
            stalled: [],
            waiting: { tasks: [], projects: [] },
            balance: [],
            goals: [],
        });
        expect(body.week.days).toHaveLength(7);
    });

    it('lists the inbox, oldest first', async () => {
        await InboxItem.create({
            content: 'Call the bank',
            user_id: user.id,
            source: 'web',
        });
        await InboxItem.create({
            content: 'Gone',
            user_id: user.id,
            source: 'web',
            status: 'processed',
        });
        const { inbox } = await review();
        expect(inbox.count).toBe(1);
        expect(inbox.items[0].title).toBe('Call the bank');
    });

    it('finds projects with nothing to do and quiet ones', async () => {
        const busy = await project('Busy');
        await task('Next', { project_id: busy.id });
        await project('Empty');
        const quiet = await project('Quiet');
        const old = await task('Old', { project_id: quiet.id });
        await age('projects', quiet.id, 20);
        await age('tasks', old.id, 16);
        await project('Finished', { status: 'done' });

        const { stalled } = await review();
        expect(
            stalled.map((p) => [p.name, p.open_tasks, p.days_quiet])
        ).toEqual([
            ['Quiet', 1, 16],
            ['Empty', 0, 0],
        ]);
    });

    it('lists tasks and projects that wait on someone', async () => {
        await task('Reply from school', { status: 4 });
        await project('Visa', { status: 'waiting' });
        const { waiting, stalled } = await review();
        expect(waiting.tasks.map((t) => t.name)).toEqual(['Reply from school']);
        expect(waiting.projects.map((p) => p.name)).toEqual(['Visa']);
        expect(stalled).toEqual([]);
    });

    it('counts a task in the area of its project, and repeating ones', async () => {
        const home = await Area.create({ name: 'Home', user_id: user.id });
        const work = await Area.create({ name: 'Work', user_id: user.id });
        const paint = await project('Paint', { area_id: home.id });
        await task('Buy paint', { project_id: paint.id });
        await task('Sand walls', {
            project_id: paint.id,
            status: 2,
            completed_at: new Date(),
        });
        await task('Long ago', {
            area_id: work.id,
            status: 2,
            completed_at: moment().subtract(9, 'days').toDate(),
        });
        const bins = await task('Bins', {
            area_id: home.id,
            recurrence_type: 'weekly',
        });
        await RecurringCompletion.create({
            task_id: bins.id,
            completed_at: new Date(),
            original_due_date: new Date(),
        });

        const { balance, done_count } = await review();
        expect(done_count).toBe(2);
        expect(balance.map((a) => [a.name, a.done, a.open])).toEqual([
            ['Home', 2, 2],
            ['Work', 0, 0],
        ]);
    });

    it('spreads the next seven days by the local date', async () => {
        const at = (days, hour) =>
            today.clone().add(days, 'days').hour(hour).toDate();
        await task('Late', { due_date: at(-1, 23) });
        await task('Today', { due_date: at(0, 1) });
        await task('Day six', { due_date: at(6, 23) });
        await task('Next week', { due_date: at(7, 1) });
        await task('Done', { due_date: at(2, 9), status: 2 });
        await Person.create({
            name: 'Sam',
            user_id: user.id,
            birthday: `--${today.clone().add(1, 'day').format('MM-DD')}`,
        });

        const { week } = await review();
        expect(week.overdue.map((t) => t.name)).toEqual(['Late']);
        expect(week.days[0].date).toBe(today.format('YYYY-MM-DD'));
        expect(week.days.map((d) => d.tasks.map((t) => t.name))).toEqual([
            ['Today'],
            [],
            [],
            [],
            [],
            [],
            ['Day six'],
        ]);
        expect(week.days[1].events.map((e) => e.title)).toEqual([
            'Sam: birthday',
        ]);
    });

    it('shows how active goals moved, also through their projects', async () => {
        const goal = await Goal.create({
            title: 'Run a race',
            user_id: user.id,
            target_date: '2020-01-01',
        });
        await Goal.create({
            title: 'Later',
            user_id: user.id,
            status: 'paused',
        });
        const training = await project('Training', { goal_id: goal.id });
        await task('Buy shoes', { project_id: training.id });
        await task('First run', {
            project_id: training.id,
            status: 2,
            completed_at: new Date(),
        });
        const { goals } = await review();
        expect(goals).toHaveLength(1);
        expect(goals[0]).toMatchObject({
            title: 'Run a race',
            open: 1,
            done: 1,
            is_late: true,
        });
    });

    it('leaves out what belongs to someone else', async () => {
        const other = await createTestUser({ email: 'other@example.com' });
        await Task.create({
            name: 'Private',
            user_id: other.id,
            status: 4,
            due_date: new Date(),
        });
        await Project.create({
            name: 'Private',
            user_id: other.id,
            status: 'in_progress',
        });
        expect(JSON.stringify(await review())).not.toContain('Private');
    });

    it('remembers when it was finished', async () => {
        await agent.post('/api/reports/weekly-review/finish').expect(200);
        const { last_reviewed_at } = await review();
        expect(moment().diff(last_reviewed_at, 'minutes')).toBe(0);
    });
});
