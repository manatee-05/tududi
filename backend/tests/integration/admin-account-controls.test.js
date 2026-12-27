const request = require('supertest');
const app = require('../../app');
const {
    Role,
    User,
    ApiToken,
    AuthAuditLog,
    EmailDelivery,
    Setting,
    Feedback,
} = require('../../models');
const { createTestUser } = require('../helpers/testUtils');
const { createApiToken } = require('../../modules/users/apiTokenService');
const emailService = require('../../services/emailService');
const oidcService = require('../../modules/oidc/service');
const providerConfig = require('../../modules/oidc/providerConfig');

async function loginAgent(email, password = 'password123') {
    const agent = request.agent(app);
    const res = await agent.post('/api/login').send({ email, password });
    expect(res.status).toBe(200);
    return agent;
}

async function makeAdmin(user) {
    const [role] = await Role.findOrCreate({
        where: { user_id: user.id },
        defaults: { user_id: user.id, is_admin: true },
    });
    await role.update({ is_admin: true });
}

const events = async (type) =>
    (await AuthAuditLog.findAll({ where: { event_type: type } })).map((e) => ({
        user_id: e.user_id,
        ...JSON.parse(e.metadata),
    }));

describe('Admin account controls', () => {
    let admin, adminAgent, member;

    beforeEach(async () => {
        admin = await createTestUser({ email: 'admin@example.com' });
        member = await createTestUser({ email: 'member@example.com' });
        await makeAdmin(admin);
        adminAgent = await loginAgent('admin@example.com');
    });

    describe('who may use them', () => {
        const calls = (id) => [
            ['get', `/api/admin/users/${id}/access`],
            ['post', `/api/admin/users/${id}/suspend`],
            ['post', `/api/admin/users/${id}/reactivate`],
            ['post', `/api/admin/users/${id}/sign-out`],
            ['delete', `/api/admin/users/${id}/api-keys/1`],
            ['delete', `/api/admin/users/${id}/apps/abc`],
            ['get', '/api/admin/activity'],
            ['get', '/api/admin/status'],
            ['get', '/api/admin/email'],
            ['post', '/api/admin/email/test'],
            ['post', '/api/admin/oidc-config/test'],
        ];

        it('refuses a user who is not an admin', async () => {
            const agent = await loginAgent('member@example.com');
            for (const [method, path] of calls(admin.id)) {
                const res = await agent[method](path);
                expect([path, res.status]).toEqual([path, 403]);
            }
            await admin.reload();
            expect(admin.suspended_at).toBeNull();
        });

        it('refuses a request without a session', async () => {
            for (const [method, path] of calls(admin.id)) {
                const res = await request(app)[method](path);
                expect([path, res.status]).toEqual([path, 401]);
            }
        });
    });

    describe('suspending', () => {
        const suspend = (id = member.id) =>
            adminAgent.post(`/api/admin/users/${id}/suspend`);

        it('ends open sessions and refuses new sign-ins', async () => {
            const agent = await loginAgent('member@example.com');
            expect((await agent.get('/api/tasks')).status).toBe(200);

            const res = await suspend();
            expect(res.status).toBe(200);
            expect(res.body.suspended_at).toBeTruthy();

            expect((await agent.get('/api/tasks')).status).toBe(401);
            const login = await request(app).post('/api/login').send({
                email: 'member@example.com',
                password: 'password123',
            });
            expect(login.status).toBe(403);
            expect(JSON.stringify(login.body)).toContain('suspended');
        });

        it('does not tell a stranger with a wrong password', async () => {
            await suspend();
            const login = await request(app).post('/api/login').send({
                email: 'member@example.com',
                password: 'wrong-password',
            });
            expect(login.status).toBe(401);
            expect(JSON.stringify(login.body)).not.toContain('suspended');
        });

        it('blocks API keys until the account is reactivated', async () => {
            const { rawToken } = await createApiToken({
                userId: member.id,
                name: 'Script',
            });
            const call = () =>
                request(app)
                    .get('/api/v1/tasks')
                    .set('Authorization', `Bearer ${rawToken}`);
            expect((await call()).status).toBe(200);
            await suspend();
            expect((await call()).status).toBeGreaterThanOrEqual(401);

            const res = await adminAgent.post(
                `/api/admin/users/${member.id}/reactivate`
            );
            expect(res.body.suspended_at).toBeNull();
            expect((await call()).status).toBe(200);
            await loginAgent('member@example.com');
        });

        it('refuses your own account', async () => {
            expect((await suspend(admin.id)).status).toBe(403);
        });

        it('never leaves the server without a working admin', async () => {
            const second = await createTestUser({ email: 'two@example.com' });
            await makeAdmin(second);
            expect((await suspend(second.id)).status).toBe(200);

            // The only other admin is suspended, so this one cannot step down.
            const res = await adminAgent
                .put(`/api/admin/users/${admin.id}`)
                .send({ role: 'user' });
            expect(res.status).toBe(400);
        });

        it('answers 404 for an account that does not exist', async () => {
            expect((await suspend(999999)).status).toBe(404);
        });

        it('shows in the user list', async () => {
            await suspend();
            const res = await adminAgent.get('/api/admin/users');
            const row = res.body.find((u) => u.id === member.id);
            expect(row.suspended_at).toBeTruthy();
            expect(row.has_password).toBe(true);
            const self = res.body.find((u) => u.id === admin.id);
            expect(self.suspended_at).toBeNull();
            expect(self.last_sign_in_at).toBeTruthy();
        });
    });

    describe('access', () => {
        it('lists and revokes sessions and API keys', async () => {
            const agent = await loginAgent('member@example.com');
            const { tokenRecord } = await createApiToken({
                userId: member.id,
                name: 'Script',
            });

            const res = await adminAgent.get(
                `/api/admin/users/${member.id}/access`
            );
            expect(res.status).toBe(200);
            expect(res.body.sessions).toBe(1);
            expect(res.body.api_keys.map((k) => k.name)).toEqual(['Script']);
            expect(JSON.stringify(res.body)).not.toContain('token_hash');
            expect(res.body.recent[0].type).toBe('login_success');

            const revoked = await adminAgent.delete(
                `/api/admin/users/${member.id}/api-keys/${tokenRecord.id}`
            );
            expect(revoked.status).toBe(204);
            await tokenRecord.reload();
            expect(tokenRecord.revoked_at).toBeTruthy();

            const out = await adminAgent.post(
                `/api/admin/users/${member.id}/sign-out`
            );
            expect(out.body.signed_out).toBe(1);
            expect((await agent.get('/api/tasks')).status).toBe(401);
        });

        it("does not revoke another user's key through the wrong account", async () => {
            const { tokenRecord } = await createApiToken({
                userId: admin.id,
                name: 'Mine',
            });
            const res = await adminAgent.delete(
                `/api/admin/users/${member.id}/api-keys/${tokenRecord.id}`
            );
            expect(res.status).toBe(404);
            const kept = await ApiToken.findByPk(tokenRecord.id);
            expect(kept.revoked_at).toBeNull();
        });

        it('keeps your own session when you sign yourself out elsewhere', async () => {
            const other = await loginAgent('admin@example.com');
            await adminAgent.post(`/api/admin/users/${admin.id}/sign-out`);
            expect((await adminAgent.get('/api/admin/users')).status).toBe(200);
            expect((await other.get('/api/admin/users')).status).toBe(401);
        });
    });

    describe('activity', () => {
        it('records what an admin did and who did it', async () => {
            await adminAgent
                .put(`/api/admin/users/${member.id}`)
                .send({ name: 'Mo', role: 'admin' });
            await adminAgent.post(`/api/admin/users/${member.id}/suspend`);
            await adminAgent
                .post('/api/admin/toggle-registration')
                .send({ enabled: true });

            expect(await events('admin_user_updated')).toEqual([
                {
                    user_id: member.id,
                    actor_id: admin.id,
                    fields: ['name', 'role'],
                    role: 'admin',
                },
            ]);

            const res = await adminAgent.get(
                '/api/admin/activity?category=admin'
            );
            expect(res.status).toBe(200);
            expect(res.body.events.map((e) => e.type)).toEqual([
                'admin_registration_changed',
                'admin_user_suspended',
                'admin_user_updated',
            ]);
            expect(res.body.events[1].actor.id).toBe(admin.id);
            expect(res.body.events[1].user.label).toContain('Mo');
        });

        it('keeps the name of a deleted account', async () => {
            await adminAgent.delete(`/api/admin/users/${member.id}`);
            expect(await User.findByPk(member.id)).toBeNull();
            const [event] = await events('admin_user_deleted');
            expect(event.user_id).toBeNull();
            expect(event.label).toBeTruthy();
        });

        it('pages from the newest back and rejects unknown filters', async () => {
            await AuthAuditLog.bulkCreate(
                Array.from({ length: 5 }, () => ({
                    user_id: member.id,
                    event_type: 'login_failed',
                    auth_method: 'email_password',
                }))
            );
            const path = `/api/admin/activity?category=failed&user_id=${member.id}&limit=2`;
            const first = (await adminAgent.get(path)).body;
            expect(first.events).toHaveLength(2);
            const second = (
                await adminAgent.get(`${path}&before=${first.next_before}`)
            ).body;
            expect(second.events[0].id).toBeLessThan(first.events[1].id);
            const last = (
                await adminAgent.get(`${path}&before=${second.next_before}`)
            ).body;
            expect(last.events).toHaveLength(1);
            expect(last.next_before).toBeNull();

            const bad = await adminAgent.get('/api/admin/activity?category=x');
            expect(bad.status).toBe(400);
            const proto = await adminAgent.get(
                '/api/admin/activity?category=constructor'
            );
            expect(proto.status).toBe(400);
        });
    });

    describe('status', () => {
        it('describes the server and what needs doing', async () => {
            await Feedback.create({
                user_id: member.id,
                type: 'bug',
                message: 'It broke',
            });
            await AuthAuditLog.bulkCreate(
                Array.from({ length: 10 }, () => ({
                    event_type: 'login_failed',
                    auth_method: 'email_password',
                }))
            );
            await adminAgent
                .post('/api/admin/toggle-registration')
                .send({ enabled: true });
            const res = await adminAgent.get('/api/admin/status');
            expect(res.status).toBe(200);
            expect(res.body.system.version).toBe(
                require('../../../package.json').version
            );
            expect(res.body.system.database.size_bytes).toBeGreaterThan(0);
            const byKey = Object.fromEntries(
                res.body.attention.map((a) => [a.key, a])
            );
            expect(byKey.failed_sign_ins.count).toBe(10);
            expect(byKey.feedback_open.count).toBe(1);
            expect(byKey.admins_without_mfa.count).toBe(1);
            expect(byKey.registration_without_email).toBeTruthy();
            expect(byKey.registration_open).toBeUndefined();
        });
    });

    describe('email', () => {
        it('lists failed deliveries', async () => {
            await EmailDelivery.create({
                user_id: member.id,
                email: 'verification',
                recipient: member.email,
                subject: 'Verify',
                language: 'en',
                status: 'failed',
                error: 'Refused',
            });
            const res = await adminAgent.get('/api/admin/email');
            expect(res.body.enabled).toBe(false);
            expect(res.body.failures[0].error).toBe('Refused');
        });

        it('sends the test only to the admin who asked', async () => {
            jest.spyOn(emailService, 'isEmailEnabled').mockReturnValue(true);
            jest.spyOn(emailService, 'verifyEmailConnection').mockResolvedValue(
                { success: true }
            );
            const send = jest
                .spyOn(emailService, 'sendEmail')
                .mockResolvedValue({ success: true });
            const res = await adminAgent
                .post('/api/admin/email/test')
                .send({ to: 'someone@example.com' });
            expect(res.body).toEqual({
                sent: true,
                to: 'admin@example.com',
                error: null,
            });
            expect(send).toHaveBeenCalledTimes(1);
            expect(send.mock.calls[0][0].to).toBe('admin@example.com');
        });

        it('says so when email is off', async () => {
            const res = await adminAgent.post('/api/admin/email/test');
            expect(res.status).toBe(400);
        });
    });

    describe('single sign-on', () => {
        const env = process.env.PASSWORD_AUTH_ENABLED;
        afterEach(async () => {
            if (env === undefined) delete process.env.PASSWORD_AUTH_ENABLED;
            else process.env.PASSWORD_AUTH_ENABLED = env;
            await Setting.destroy({ where: { key: 'oidc_config' } });
            providerConfig.reloadProviders();
        });

        it('will not be turned off when passwords are off too', async () => {
            process.env.PASSWORD_AUTH_ENABLED = 'false';
            const res = await adminAgent
                .put('/api/admin/oidc-config')
                .send({ enabled: false, providers: [] });
            expect(res.status).toBe(400);
            expect(
                await Setting.findOne({ where: { key: 'oidc_config' } })
            ).toBeNull();
        });

        it('tests an issuer', async () => {
            const test = jest
                .spyOn(oidcService, 'testIssuer')
                .mockResolvedValue({ ok: true, issuer: 'x', reason: null });
            const res = await adminAgent
                .post('/api/admin/oidc-config/test')
                .send({ issuer: ' https://id.example.com/o/tasks/ ' });
            expect(res.body.ok).toBe(true);
            expect(test).toHaveBeenCalledWith(
                'https://id.example.com/o/tasks/'
            );
            const bad = await adminAgent
                .post('/api/admin/oidc-config/test')
                .send({ issuer: 'file:///etc/passwd' });
            expect(bad.status).toBe(400);
        });
    });
});
