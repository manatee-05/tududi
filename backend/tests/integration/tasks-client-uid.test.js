const request = require('supertest');
const app = require('../../app');
const { Task } = require('../../models');
const { createTestUser } = require('../helpers/testUtils');

// The Android app creates tasks offline with its own uid and may send the
// same create again after a lost response (docs/32-android-app.md).
describe('POST /api/task with a client uid', () => {
    let agent;

    beforeEach(async () => {
        await createTestUser({ email: 'offline@example.com' });
        agent = request.agent(app);
        await agent.post('/api/login').send({
            email: 'offline@example.com',
            password: 'password123',
        });
    });

    it('keeps the uid the client picked', async () => {
        const res = await agent
            .post('/api/task')
            .send({ name: 'Buy milk', uid: 'abc123def456ghi' });

        expect(res.status).toBe(201);
        expect(res.body.uid).toBe('abc123def456ghi');
    });

    it('answers a repeated create with the first task, not a copy', async () => {
        const body = { name: 'Buy milk', uid: 'abc123def456ghj' };
        const first = await agent.post('/api/task').send(body);
        const again = await agent.post('/api/task').send(body);

        expect(first.status).toBe(201);
        expect(again.status).toBe(200);
        expect(again.body.uid).toBe(first.body.uid);
        expect(again.body.id).toBe(first.body.id);
        expect(await Task.count({ where: { name: 'Buy milk' } })).toBe(1);
    });

    it('refuses a uid in the wrong format', async () => {
        const res = await agent
            .post('/api/task')
            .send({ name: 'Bad', uid: 'not-a-valid-uid' });

        expect(res.status).toBe(400);
    });

    it("refuses another user's uid without showing their task", async () => {
        await agent
            .post('/api/task')
            .send({ name: 'Mine', uid: 'abc123def456ghk' });

        await createTestUser({ email: 'other@example.com' });
        const other = request.agent(app);
        await other.post('/api/login').send({
            email: 'other@example.com',
            password: 'password123',
        });
        const res = await other
            .post('/api/task')
            .send({ name: 'Theirs', uid: 'abc123def456ghk' });

        expect(res.status).toBe(409);
        expect(res.body.name).toBeUndefined();
    });

    it('still picks a uid when none is sent', async () => {
        const res = await agent.post('/api/task').send({ name: 'Plain' });

        expect(res.status).toBe(201);
        expect(res.body.uid).toMatch(/^[0-9a-km-np-z]{15}$/);
    });
});
