'use strict';

const request = require('supertest');
const app = require('../../app');
const { createTestUser } = require('../helpers/testUtils');

describe('PUT /api/profile/ui-settings', () => {
    let agent;

    beforeEach(async () => {
        await createTestUser({ email: 'test@example.com' });
        agent = request.agent(app);
        await agent.post('/api/login').send({
            email: 'test@example.com',
            password: 'password123',
        });
    });

    it('saves the projects someday setting', async () => {
        await agent
            .put('/api/profile/ui-settings')
            .send({ project: { list: { showSomeday: true } } });

        const profile = await agent.get('/api/profile');
        expect(profile.body.ui_settings.project.list).toEqual({
            showSomeday: true,
        });
    });

    it('saves the projects completed setting', async () => {
        await agent.put('/api/profile/ui-settings').send({
            project: { list: { showSomeday: false, showCompleted: true } },
        });

        const profile = await agent.get('/api/profile');
        expect(profile.body.ui_settings.project.list).toEqual({
            showSomeday: false,
            showCompleted: true,
        });
    });

    it('keeps the list filters when project details change', async () => {
        await agent
            .put('/api/profile/ui-settings')
            .send({ project: { list: { showSomeday: true } } });
        await agent
            .put('/api/profile/ui-settings')
            .send({ project: { details: { showMetrics: false } } });

        const profile = await agent.get('/api/profile');
        expect(profile.body.ui_settings.project.list.showSomeday).toBe(true);
        expect(profile.body.ui_settings.project.details.showMetrics).toBe(
            false
        );
    });

    it('saves the Everyone column order, deduped and trimmed', async () => {
        const res = await agent.put('/api/profile/ui-settings').send({
            everyone: { column_order: [' b ', 'a', 'b', '', 7] },
        });
        expect(res.status).toBe(200);

        const profile = await agent.get('/api/profile');
        expect(profile.body.ui_settings.everyone).toEqual({
            column_order: ['b', 'a'],
        });
    });

    it('rejects a column order that is not a list', async () => {
        const res = await agent
            .put('/api/profile/ui-settings')
            .send({ everyone: { column_order: 'a,b' } });
        expect(res.status).toBe(400);
    });

    it('keeps the Everyone column order on a full profile save', async () => {
        await agent
            .put('/api/profile/ui-settings')
            .send({ everyone: { column_order: ['a', 'b'] } });
        await agent
            .patch('/api/profile')
            .send({ ui_settings: { project: { details: {} } } });

        const profile = await agent.get('/api/profile');
        expect(profile.body.ui_settings.everyone.column_order).toEqual([
            'a',
            'b',
        ]);
    });

    it('saves the area tab order, without repeats or unknown tabs', async () => {
        const res = await agent.put('/api/profile/ui-settings').send({
            area: { tab_order: ['tasks', 'notes', 'projects', 'tasks', 7] },
        });
        expect(res.status).toBe(200);

        const user = await agent.get('/api/current_user');
        expect(user.body.user.ui_settings.area).toEqual({
            tab_order: ['tasks', 'projects'],
        });
    });

    it('rejects an area tab order that is not a list', async () => {
        const res = await agent
            .put('/api/profile/ui-settings')
            .send({ area: { tab_order: 'tasks' } });
        expect(res.status).toBe(400);
    });

    it('keeps the area tab order on a full profile save', async () => {
        await agent
            .put('/api/profile/ui-settings')
            .send({ area: { tab_order: ['tasks', 'projects'] } });
        await agent
            .patch('/api/profile')
            .send({ ui_settings: { project: { details: {} } } });

        const profile = await agent.get('/api/profile');
        expect(profile.body.ui_settings.area.tab_order).toEqual([
            'tasks',
            'projects',
        ]);
    });

    describe('Eisenhower categories', () => {
        const settings = {
            quadrants: { do_now: { name: 'Today', color: '#15803d' } },
            urgent: { tags: ['asap'], due_within_days: 2 },
            important: { tags: [], min_priority: 2 },
        };
        const save = (eisenhower) =>
            agent.put('/api/profile/ui-settings').send({ eisenhower });

        it('saves them and keeps them on a full profile save', async () => {
            expect((await save(settings)).status).toBe(200);
            await agent
                .patch('/api/profile')
                .send({ ui_settings: { project: { details: {} } } });

            const profile = await agent.get('/api/profile');
            expect(profile.body.ui_settings.eisenhower).toEqual(settings);
        });

        it('trims names, drops repeated tags and unknown categories', async () => {
            const res = await save({
                ...settings,
                quadrants: { do_now: { name: ' Now ' }, other: { name: 'x' } },
                urgent: { tags: ['asap', ' ASAP '], due_within_days: null },
            });
            expect(res.body.ui_settings.eisenhower.quadrants).toEqual({
                do_now: { name: 'Now' },
            });
            expect(res.body.ui_settings.eisenhower.urgent.tags).toEqual([
                'asap',
            ]);
        });

        it.each([
            ['an empty rule', { urgent: { tags: [], due_within_days: null } }],
            ['a shared tag', { important: { tags: ['ASAP'] } }],
            ['a bad tag', { urgent: { tags: ['a/b'] } }],
            ['a bad priority', { important: { min_priority: 9 } }],
            ['a bad color', { quadrants: { do_now: { color: 'red;' } } }],
        ])('rejects %s', async (_name, change) => {
            expect((await save({ ...settings, ...change })).status).toBe(400);
        });
    });
});
