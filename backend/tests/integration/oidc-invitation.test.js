'use strict';

process.env.TUDUDI_SESSION_SECRET =
    process.env.TUDUDI_SESSION_SECRET || 'oidc-invitation-session-secret';

const request = require('supertest');

const mockSent = [];
jest.mock('../../services/emailService', () => ({
    isEmailEnabled: () => true,
    initializeEmailService: () => {},
    verifyEmailConnection: async () => ({ success: true }),
    sendEmail: async (message) => {
        mockSent.push(message);
        return { success: true, messageId: 'test' };
    },
}));
// Same fake identity provider as oidc-flow-binding.test.js.
jest.mock('openid-client', () => {
    const actual = jest.requireActual('openid-client');
    return {
        generators: actual.generators,
        Issuer: { discover: jest.fn() },
        __client: {
            authorizationUrl: jest.fn(),
            callback: jest.fn(),
            userinfo: jest.fn(),
        },
    };
});

const { Issuer, __client: idpClient } = require('openid-client');
const { OIDCIdentity, Role, Setting, User } = require('../../models');
const providerConfig = require('../../modules/oidc/providerConfig');
const oidcService = require('../../modules/oidc/service');
const app = require('../../app');
const { createTestUser } = require('../helpers/testUtils');

const setSignUps = (on) =>
    Setting.upsert({ key: 'registration_enabled', value: String(on) });

describe('First sign-in with Manatee ID', () => {
    let claims;
    let lastState;
    let admin;
    let stamp = 0;

    beforeEach(async () => {
        jest.replaceProperty(process, 'env', {
            ...process.env,
            BASE_URL: 'https://todo.example.com',
            OIDC_ENABLED: 'true',
            OIDC_ISSUER_URL: 'https://id.example.com',
            OIDC_CLIENT_ID: 'client-id',
            OIDC_CLIENT_SECRET: 'client-secret',
        });
        providerConfig.reloadProviders();
        oidcService.clearIssuerCache();
        Issuer.discover.mockResolvedValue({
            metadata: { issuer: 'https://id.example.com' },
            Client: jest.fn(() => idpClient),
        });
        idpClient.authorizationUrl.mockImplementation(({ state }) => {
            lastState = state;
            return `https://id.example.com/authorize?state=${state}`;
        });
        idpClient.callback.mockImplementation(async () => ({
            claims: () => claims,
        }));
        mockSent.length = 0;
        stamp += 1;
        // What Authentik sends by default.
        claims = {
            sub: `subject-${stamp}`,
            email: `person${stamp}@example.com`,
            email_verified: false,
        };
        admin = await createTestUser({ email: `admin${stamp}@example.com` });
        await Role.update({ is_admin: true }, { where: { user_id: admin.id } });
        await setSignUps(false);
    });

    afterEach(async () => {
        await OIDCIdentity.destroy({ where: {} });
        providerConfig.reloadProviders();
    });

    const finish = (agent) =>
        agent.get(`/api/oidc/callback/manatee-id?code=abc&state=${lastState}`);
    const signIn = async (agent = request.agent(app)) => {
        await agent.get('/api/oidc/auth/manatee-id');
        return finish(agent);
    };
    const invite = async (email = claims.email) => {
        const agent = request.agent(app);
        await agent
            .post('/api/login')
            .send({ email: admin.email, password: 'password123' });
        const res = await agent.post('/api/admin/users').send({ email });
        expect(res.status).toBe(201);
        const mail = mockSent[mockSent.length - 1];
        return { mail, token: mail.text.match(/token=([a-f0-9]+)/)[1] };
    };
    const join = async (token, agent = request.agent(app)) => {
        const start = await agent
            .post('/api/oidc/invite/manatee-id')
            .send({ token });
        if (start.status !== 200) return start;
        return finish(agent);
    };
    const errorOf = (res) =>
        new URL(res.headers.location, 'https://x').searchParams.get('error');

    it('turns away someone without an invitation while sign-ups are off', async () => {
        const res = await signIn();

        expect(errorOf(res)).toMatch(/need an invitation/);
        expect(await User.count({ where: { email: claims.email } })).toBe(0);
    });

    it('lets anyone join while sign-ups are on', async () => {
        await setSignUps(true);

        expect((await signIn()).headers.location).toBe('/today');
    });

    it('lets in someone who already has an account with that email', async () => {
        await createTestUser({ email: claims.email });

        expect((await signIn()).headers.location).toBe('/today');
    });

    it('lets the first person of a new server in, as its admin', async () => {
        await Role.update({ is_admin: false }, { where: {} });

        expect((await signIn()).headers.location).toBe('/today');
        const user = await User.findOne({ where: { email: claims.email } });
        const role = await Role.findOne({ where: { user_id: user.id } });
        expect(role.is_admin).toBe(true);
    });

    it('emails an invitation that leads with Manatee ID', async () => {
        const { mail } = await invite();

        expect(mail.text).toContain('Manatee ID');
        expect(mail.text).toContain('/invite?token=');
    });

    it('joins through the invitation link, which then stops working', async () => {
        const { token } = await invite();
        const peek = await request(app)
            .post('/api/invitation/peek')
            .send({ token });
        expect(peek.body).toEqual({ email: claims.email });

        const agent = request.agent(app);
        expect((await join(token, agent)).headers.location).toBe('/today');
        expect((await agent.get('/api/profile')).body.email).toBe(claims.email);

        const user = await User.findOne({ where: { email: claims.email } });
        expect(user.email_verified).toBe(true);
        expect((await join(token)).status).toBe(404);
        expect(
            (
                await request(app)
                    .post('/api/reset-password')
                    .send({ token, password: 'password123' })
            ).status
        ).toBe(400);

        // Later sign-ins need no link.
        expect((await signIn()).headers.location).toBe('/today');
    });

    it('accepts a Manatee ID with another email through the link', async () => {
        const { token } = await invite('invited-address@example.com');

        const agent = request.agent(app);
        expect((await join(token, agent)).headers.location).toBe('/today');
        expect((await agent.get('/api/profile')).body.email).toBe(
            'invited-address@example.com'
        );
    });

    it('does not hand an invitation to someone who only shows its address', async () => {
        await invite();

        expect(errorOf(await signIn())).toMatch(/link in your invitation/);
        expect(await OIDCIdentity.count()).toBe(0);
    });

    it('takes an address the provider has verified as proof', async () => {
        await invite();
        claims.email_verified = true;

        expect((await signIn()).headers.location).toBe('/today');
    });

    it('refuses an expired invitation, also one that expires on the way', async () => {
        const { token } = await invite();
        const agent = request.agent(app);
        await agent.post('/api/oidc/invite/manatee-id').send({ token });
        await User.update(
            { password_reset_token_expires_at: new Date(0) },
            { where: { email: claims.email } }
        );

        expect(errorOf(await finish(agent))).toMatch(/does not work any more/);
        expect((await join(token)).status).toBe(404);
    });

    it('refuses a Manatee ID that already has another account', async () => {
        await createTestUser({ email: claims.email });
        await signIn();
        const { token } = await invite('second@example.com');

        expect(errorOf(await join(token))).toMatch(/already belongs/);
    });

    it('does not treat a password reset link as an invitation', async () => {
        const user = await createTestUser({ email: claims.email });
        const {
            issueResetToken,
        } = require('../../modules/auth/passwordResetService');
        const token = await issueResetToken(user);

        expect((await join(token)).status).toBe(404);
    });

    it('sends a phone that is refused back to the same message', async () => {
        // The Android app opens this same address in the browser.
        const agent = request.agent(app);
        const start = await agent.get('/api/oidc/auth/manatee-id');
        expect(start.status).toBe(302);
        expect((await finish(agent)).headers.location).toMatch(
            /^\/login\?error=You%20need%20an%20invitation/
        );
    });

    it('tells the pages whether signing in opens an account', async () => {
        const signUp = async () =>
            (await request(app).get('/api/oidc/providers')).body.providers[0]
                .sign_up;
        expect(await signUp()).toBe(false);
        await setSignUps(true);
        expect(await signUp()).toBe(true);
    });
});
