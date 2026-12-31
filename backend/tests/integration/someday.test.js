const request = require('supertest');
const app = require('../../app');
const { Project, Tag, Task, User, View, sequelize } = require('../../models');
const { importUserData } = require('../../services/userDataTransfer');
const { createTestUser } = require('../helpers/testUtils');
const migration = require('../../migrations/20261227100000-someday-without-today-tag');

const somedayTagOf = (user) =>
    Tag.findOne({ where: { user_id: user.id, name: 'Someday' } });

describe('Someday', () => {
    let user;
    let agent;
    let someday;

    beforeEach(async () => {
        user = await createTestUser({ email: 'someday@example.com' });
        agent = request.agent(app);
        await agent
            .post('/api/login')
            .send({ email: 'someday@example.com', password: 'password123' });
        someday = await somedayTagOf(user);
    });

    const names = async (query) => {
        const res = await agent.get(`/api/tasks?${query}`);
        expect(res.status).toBe(200);
        return res.body.tasks.map((task) => task.name).sort();
    };

    describe('the tag', () => {
        it('is the only built-in tag a new account gets', async () => {
            const tags = await Tag.findAll({ where: { user_id: user.id } });
            expect(tags.map((tag) => tag.name)).toEqual(['Someday']);
            expect(tags[0].tag_type).toBe('system');
        });

        it('is the same tag however it is typed', async () => {
            const task = await agent
                .post('/api/task')
                .send({ name: 'Learn piano', tags: [{ name: 'someday' }] });
            expect(task.status).toBe(201);
            const project = await agent
                .post('/api/project')
                .send({ name: 'Boat', tags: [{ name: 'SOMEDAY' }] });
            expect(project.status).toBe(201);

            expect(await someday.countTasks()).toBe(1);
            expect(await someday.countProjects()).toBe(1);
            expect(await Tag.count({ where: { user_id: user.id } })).toBe(1);
        });

        it('cannot be created a second time in another case', async () => {
            const res = await agent.post('/api/tag').send({ name: 'someday' });
            expect(res.status).toBe(409);
        });
    });

    describe('GET /api/tasks?someday=', () => {
        beforeEach(async () => {
            const parkedProject = await Project.create({
                name: 'Boat',
                user_id: user.id,
            });
            await parkedProject.addTag(someday);
            const make = (values) =>
                Task.create({
                    user_id: user.id,
                    status: Task.STATUS.NOT_STARTED,
                    ...values,
                });
            await make({ name: 'Active' });
            const parked = await make({ name: 'Parked' });
            await parked.addTag(someday);
            const finished = await make({
                name: 'Finished',
                status: Task.STATUS.DONE,
            });
            await finished.addTag(someday);
            await make({ name: 'In project', project_id: parkedProject.id });
        });

        it('leaves lists alone unless asked', async () => {
            expect(await names('status=active')).toEqual([
                'Active',
                'In project',
                'Parked',
            ]);
        });

        it('exclude hides open parked work, also inside a parked project', async () => {
            expect(await names('status=active&someday=exclude')).toEqual([
                'Active',
            ]);
        });

        it('exclude keeps finished tasks', async () => {
            expect(await names('status=completed&someday=exclude')).toEqual([
                'Finished',
            ]);
        });

        it('exclude keeps open work when nothing is parked', async () => {
            await someday.destroy();
            expect(await names('status=active&someday=exclude')).toEqual([
                'Active',
                'In project',
                'Parked',
            ]);
        });

        it('exclude counts only what it returns', async () => {
            const res = await agent.get(
                '/api/tasks?status=active&someday=exclude&limit=20&offset=0'
            );
            expect(res.body.pagination.total).toBe(1);
        });

        it('only returns parked work', async () => {
            expect(await names('status=active&someday=only')).toEqual([
                'In project',
                'Parked',
            ]);
        });
    });

    describe('migration', () => {
        it('removes the today tag, keeps its tasks and capitalizes someday', async () => {
            await someday.update({ name: 'someday', pinned: true });
            const today = await Tag.create({
                name: 'today',
                user_id: user.id,
                tag_type: 'system',
            });
            const work = await Tag.create({ name: 'work', user_id: user.id });
            const other = await Tag.create({
                name: 'Someday',
                user_id: user.id,
            });
            const task = await Task.create({
                name: 'Call the bank',
                user_id: user.id,
            });
            await task.setTags([today, work]);
            const both = await Task.create({ name: 'Both', user_id: user.id });
            await both.setTags([someday, other]);
            const spelled = await Task.create({
                name: 'Other spelling',
                user_id: user.id,
            });
            await spelled.setTags([other]);
            const view = await View.create({
                name: 'Parked',
                user_id: user.id,
                tags: ['someday', 'work'],
            });
            await user.update({
                ui_settings: { focus: { tags: ['today'] }, kept: 1 },
            });

            await migration.up(sequelize.getQueryInterface());

            const tags = await Tag.findAll({
                where: { user_id: user.id },
                order: [['name', 'ASC']],
            });
            expect(tags.map((tag) => tag.name).sort()).toEqual([
                'Someday',
                'work',
            ]);
            const kept = await somedayTagOf(user);
            expect(kept.id).toBe(someday.id);
            expect(kept.pinned).toBe(false);
            const tagNames = async (row) =>
                (await row.getTags()).map((tag) => tag.name);
            expect(await tagNames(task)).toEqual(['work']);
            expect(await tagNames(both)).toEqual(['Someday']);
            expect(await tagNames(spelled)).toEqual(['Someday']);
            expect((await View.findByPk(view.id)).tags).toEqual([
                'Someday',
                'work',
            ]);
            expect((await User.findByPk(user.id)).ui_settings).toEqual({
                focus: null,
                kept: 1,
            });
        });

        it('leaves a today tag someone made themselves', async () => {
            await Tag.create({ name: 'Today', user_id: user.id });
            await migration.up(sequelize.getQueryInterface());
            expect(
                await Tag.count({ where: { user_id: user.id, name: 'Today' } })
            ).toBe(1);
        });
    });

    it('a backup from before does not bring the today tag back', async () => {
        await importUserData(
            user.id,
            {
                version: 'v2.1.0',
                format: 2,
                data: {
                    areas: [],
                    projects: [],
                    notes: [],
                    tags: [
                        {
                            uid: 'tagtoday0000001',
                            name: 'today',
                            tag_type: 'system',
                        },
                        {
                            uid: 'tagsomeday00001',
                            name: 'someday',
                            tag_type: 'system',
                        },
                    ],
                    tasks: [
                        {
                            uid: 'backuptask00001',
                            name: 'From the backup',
                            tag_uids: ['tagtoday0000001', 'tagsomeday00001'],
                        },
                    ],
                },
            },
            { merge: true }
        );
        const task = await Task.findOne({ where: { uid: 'backuptask00001' } });
        const tags = await task.getTags();
        expect(tags.map((tag) => tag.id)).toEqual([someday.id]);
        expect(await Tag.count({ where: { user_id: user.id } })).toBe(1);
    });
});
