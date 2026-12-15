const crypto = require('crypto');
const request = require('supertest');
const app = require('../../app');
const { ApiToken } = require('../../models');
const { createTestUser } = require('../helpers/testUtils');
const mobileService = require('../../modules/mobile/service');

const base64url = (buffer) =>
    buffer
        .toString('base64')
        .replace(/\+/g, '-')
        .replace(/\//g, '_')
        .replace(/=+$/, '');

const pkcePair = () => {
    const verifier = base64url(crypto.randomBytes(32));
    const challenge = base64url(
        crypto.createHash('sha256').update(verifier).digest()
    );
    return { verifier, challenge };
};

describe('Android app pairing', () => {
    let user, agent;

    beforeEach(async () => {
        mobileService._resetForTests();
        user = await createTestUser({
            email: `pair_${Date.now()}@example.com`,
        });
        agent = request.agent(app);
        await agent.post('/api/login').send({
            email: user.email,
            password: 'password123',
        });
    });

    it('requires sign-in to make a pairing code', async () => {
        const res = await request(app).post('/api/mobile/pairings').send({});
        expect(res.status).toBe(401);
    });

    it('makes a QR pairing code that a phone redeems once for an API key', async () => {
        const created = await agent
            .post('/api/mobile/pairings')
            .send({ server_url: 'https://tasks.example.com/' });

        expect(created.status).toBe(201);
        expect(created.body.code).toMatch(/^[A-Za-z0-9_-]{43}$/);
        expect(created.body.server_url).toBe('https://tasks.example.com');
        expect(created.body.pair_url).toBe(
            `tududi://pair?server=${encodeURIComponent('https://tasks.example.com')}&code=${created.body.code}`
        );
        expect(created.body.qr_svg).toContain('<svg');

        const redeemed = await request(app)
            .post('/api/mobile/pairings/redeem')
            .send({ code: created.body.code, device_name: 'Pixel 9' });

        expect(redeemed.status).toBe(201);
        expect(redeemed.body.token).toMatch(/^tt_/);
        expect(redeemed.body.user.email).toBe(user.email);

        const token = await ApiToken.findByPk(redeemed.body.api_key_id);
        expect(token.user_id).toBe(user.id);
        expect(token.name).toBe('Android app (Pixel 9)');

        const profile = await request(app)
            .get('/api/v1/profile')
            .set('Authorization', `Bearer ${redeemed.body.token}`);
        expect(profile.status).toBe(200);

        const again = await request(app)
            .post('/api/mobile/pairings/redeem')
            .send({ code: created.body.code });
        expect(again.status).toBe(401);
    });

    it('ignores a server_url that is not http(s)', async () => {
        const created = await agent
            .post('/api/mobile/pairings')
            .send({ server_url: 'javascript:alert(1)' });
        expect(created.status).toBe(201);
        expect(created.body.pair_url).toBeUndefined();
        expect(created.body.qr_svg).toBeUndefined();
    });

    it('needs the PKCE verifier when the code was made with a challenge', async () => {
        const { verifier, challenge } = pkcePair();
        const created = await agent
            .post('/api/mobile/pairings')
            .send({ code_challenge: challenge });
        expect(created.status).toBe(201);

        const ok = await request(app)
            .post('/api/mobile/pairings/redeem')
            .send({ code: created.body.code, code_verifier: verifier });
        expect(ok.status).toBe(201);
        expect(ok.body.token).toMatch(/^tt_/);
    });

    it('burns the code on a wrong PKCE verifier', async () => {
        const { verifier, challenge } = pkcePair();
        const created = await agent
            .post('/api/mobile/pairings')
            .send({ code_challenge: challenge });

        const wrong = await request(app)
            .post('/api/mobile/pairings/redeem')
            .send({
                code: created.body.code,
                code_verifier: pkcePair().verifier,
            });
        expect(wrong.status).toBe(401);

        const right = await request(app)
            .post('/api/mobile/pairings/redeem')
            .send({ code: created.body.code, code_verifier: verifier });
        expect(right.status).toBe(401);
    });

    it('rejects a malformed code_challenge', async () => {
        const res = await agent
            .post('/api/mobile/pairings')
            .send({ code_challenge: 'short' });
        expect(res.status).toBe(400);
    });

    it('rejects an expired code', async () => {
        const { code } = mobileService.createPairing(
            user.id,
            {},
            Date.now() - mobileService.CODE_TTL_MS - 1000
        );
        const res = await request(app)
            .post('/api/mobile/pairings/redeem')
            .send({ code });
        expect(res.status).toBe(401);
    });

    it('rejects an unknown code', async () => {
        const res = await request(app)
            .post('/api/mobile/pairings/redeem')
            .send({ code: 'not-a-real-code' });
        expect(res.status).toBe(401);
    });
});
