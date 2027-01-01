'use strict';

// Runs outside Jest (which maps the ESM-only jose package to a stub) so the
// API for other projects is exercised as it runs: the real app, a fake
// Manatee ID on a local port, and tokens with real signatures. Prints one
// result per case. Used by tests/integration/connect-api.test.js, which
// provides the database.

const http = require('http');
const crypto = require('crypto');
const { SignJWT, exportJWK, generateKeyPair } = require('jose');

const CLIENT = 'printscrip-client';
const AUDIENCE = 'tududi-api';
const READ = 'tududi:tasks.read';
const CREATE = 'tududi:tasks.create';
const RATE_MAX = 40;

async function main() {
    const { privateKey, publicKey } = await generateKeyPair('RS256');
    const stranger = await generateKeyPair('RS256');
    const jwk = { ...(await exportJWK(publicKey)), kid: 'k1', alg: 'RS256' };

    let origin;
    const idServer = http.createServer((req, res) => {
        const [, app, rest] =
            /^\/application\/o\/([^/]+)\/(.*)$/.exec(req.url) || [];
        res.setHeader('Content-Type', 'application/json');
        if (app === 'down') {
            res.statusCode = 502;
            return res.end('{}');
        }
        if (rest === '.well-known/openid-configuration') {
            const issuer = `${origin}/application/o/${app}/`;
            return res.end(
                JSON.stringify({ issuer, jwks_uri: `${issuer}jwks/` })
            );
        }
        return res.end(JSON.stringify({ keys: [jwk] }));
    });
    await new Promise((resolve) => idServer.listen(0, '127.0.0.1', resolve));
    origin = `http://127.0.0.1:${idServer.address().port}`;
    const issuerOf = (app) => `${origin}/application/o/${app}/`;

    Object.assign(process.env, {
        NODE_ENV: 'development',
        RATE_LIMITING_ENABLED: 'true',
        RATE_LIMIT_BEARER_FAILURE_MAX: '1000',
        RATE_LIMIT_CONNECT_READ_MAX: String(RATE_MAX),
        TUDUDI_CONNECT_ISSUERS: `${issuerOf('printscrip')},${issuerOf('down')}`,
        TUDUDI_CONNECT_AUDIENCE: AUDIENCE,
        TUDUDI_CONNECT_CLIENT_IDS: CLIENT,
        // The app's own full access is switched on as well, to show that
        // these tokens do not open it.
        OIDC_ENABLED: 'true',
        OIDC_ISSUER_URL: issuerOf('printscrip'),
        OIDC_CLIENT_ID: 'tasks-client',
        OIDC_CLIENT_SECRET: 'secret',
    });

    const request = require('supertest');
    const app = require('../../app');
    const {
        User,
        OIDCIdentity,
        Task,
        Project,
        AuthAuditLog,
        sequelize,
    } = require('../../models');

    const makeUser = async (name, slug = 'manatee-id', extra = {}) => {
        const user = await User.create({
            email: `${name}@example.com`,
            timezone: 'UTC',
            ...extra,
        });
        const subject = crypto.randomUUID();
        await OIDCIdentity.create({
            user_id: user.id,
            provider_slug: slug,
            subject,
            email: user.email,
        });
        return { user, subject };
    };
    const alice = await makeUser('alice');
    const bob = await makeUser('bob');
    const busy = await makeUser('busy');
    const suspended = await makeUser('suspended', 'manatee-id', {
        suspended_at: new Date(),
    });
    const elsewhere = await makeUser('elsewhere', 'other-provider');

    const project = await Project.create({
        name: 'Kitchen',
        user_id: alice.user.id,
    });
    const bobProject = await Project.create({
        name: 'Secret',
        user_id: bob.user.id,
    });
    const aliceTask = await Task.create({
        name: 'Buy flour',
        user_id: alice.user.id,
        project_id: project.id,
    });
    await Task.create({
        name: 'Strong flour',
        user_id: alice.user.id,
        parent_task_id: aliceTask.id,
    });
    await Task.create({
        name: 'Finished',
        user_id: alice.user.id,
        status: Task.STATUS.DONE,
    });
    await Task.create({
        name: 'Meditate',
        user_id: alice.user.id,
        habit_mode: true,
    });
    const bobTask = await Task.create({
        name: 'Bob only',
        user_id: bob.user.id,
        project_id: bobProject.id,
    });

    const now = Math.floor(Date.now() / 1000);
    const sign = (claims = {}, { key = privateKey, alg = 'RS256' } = {}) =>
        new SignJWT(
            JSON.parse(
                JSON.stringify({
                    iss: issuerOf('printscrip'),
                    aud: [CLIENT, AUDIENCE],
                    azp: CLIENT,
                    sub: alice.subject,
                    scope: `openid ${READ} ${CREATE}`,
                    iat: now,
                    exp: now + 300,
                    ...claims,
                })
            )
        )
            .setProtectedHeader({ alg, kid: 'k1' })
            .sign(key);

    const BASE = '/api/connect/v1';
    const results = {};
    const keep = (name, res) => {
        results[name] = {
            status: res.status,
            body: res.body,
            authenticate: res.headers['www-authenticate'] || null,
        };
        return res;
    };
    const get = async (name, path, token) =>
        keep(
            name,
            await request(app)
                .get(path)
                .set(token ? { Authorization: `Bearer ${token}` } : {})
        );
    const post = async (name, body, token) =>
        keep(
            name,
            await request(app)
                .post(`${BASE}/tasks`)
                .set('Authorization', `Bearer ${token}`)
                .send(body)
        );
    const list = async (name, claims, options) =>
        get(name, `${BASE}/tasks`, await sign(claims, options));

    const valid = await sign();
    await list('valid');
    await get('getOwn', `${BASE}/tasks/${aliceTask.uid}`, valid);
    await get('statusAll', `${BASE}/tasks?status=all`, valid);
    await get('ownProject', `${BASE}/tasks?project_uid=${project.uid}`, valid);
    await get(
        'otherProject',
        `${BASE}/tasks?project_uid=${bobProject.uid}`,
        valid
    );

    await get('noToken', `${BASE}/tasks`);
    await get('garbage', `${BASE}/tasks`, 'not-a-token');
    await get('apiKey', `${BASE}/tasks`, 'tt_1234567890');
    await list('missingScope', { scope: `openid ${CREATE}` });
    await list('noScopeClaim', { scope: undefined });
    await list('similarScope', { scope: `${READ}.extra` });
    await list('wrongIssuer', { iss: 'https://evil.example/' });
    await list('unlistedIssuer', { iss: issuerOf('other-app') });
    await list('expired', { exp: now - 60 });
    await list('noExpiry', { exp: undefined });
    await list('notYetValid', { nbf: now + 600 });
    await list('wrongAudience', { aud: CLIENT });
    await list('noAudience', { aud: undefined });
    await list('wrongKey', {}, { key: stranger.privateKey });
    await list(
        'sharedSecret',
        {},
        { key: new TextEncoder().encode('x'.repeat(32)), alg: 'HS256' }
    );
    const [, payload] = valid.split('.');
    const none = Buffer.from('{"alg":"none"}').toString('base64url');
    await get('algNone', `${BASE}/tasks`, `${none}.${payload}.`);
    await list('untrustedClient', { azp: 'unknown-client' });
    await list('noClient', { azp: undefined });
    await list('conflictingClient', { client_id: 'unknown-client' });
    await list('providerDown', { iss: issuerOf('down') });
    await list('unknownUser', {
        sub: crypto.randomUUID(),
        email: 'alice@example.com',
    });
    await list('otherProviderUser', { sub: elsewhere.subject });
    await list('suspended', { sub: suspended.subject });

    await get('otherTask', `${BASE}/tasks/${bobTask.uid}`, valid);
    await get('userInQuery', `${BASE}/tasks?user_id=${bob.user.id}`, valid);
    await get('badLimit', `${BASE}/tasks?limit=5000`, valid);
    await get('unknownPath', `${BASE}/projects`, valid);
    await get('fullApi', '/api/tasks', valid);
    process.env.OIDC_ACCESS_TOKEN_AUDIENCE = CLIENT;
    await get('fullApiWithAudience', '/api/tasks', valid);
    // Shows the case above is refused for its audience, not for bad wiring.
    await get('fullApiOwnToken', '/api/tasks', await sign({ aud: CLIENT }));

    await post(
        'create',
        {
            name: '  Order labels ',
            note: 'Two rolls',
            due_date: '2027-01-15',
            due_time: '09:30',
            priority: 'high',
        },
        valid
    );
    const created = await Task.findOne({
        where: { uid: results.create.body.uid || '' },
    });
    results.createOwner = created?.user_id === alice.user.id;
    await post(
        'createReadOnly',
        { name: 'No' },
        await sign({ scope: `openid ${READ}` })
    );
    await post('createForOther', { name: 'x', user_id: bob.user.id }, valid);
    await post('createNoName', {}, valid);
    await post('createBadDate', { name: 'x', due_date: '2027-02-31' }, valid);
    results.bobTasks = await Task.count({ where: { user_id: bob.user.id } });

    const busyToken = await sign({ sub: busy.subject });
    let last;
    for (let i = 0; i < RATE_MAX; i++) {
        last = await request(app)
            .get(`${BASE}/tasks`)
            .set('Authorization', `Bearer ${busyToken}`);
    }
    results.lastAllowed = last.status;
    await get('rateLimited', `${BASE}/tasks`, busyToken);
    await list('otherUserNotLimited', { sub: bob.subject });

    process.env.TUDUDI_CONNECT_CLIENT_IDS = '';
    await get('noTrustedClients', `${BASE}/tasks`, valid);

    // Log rows are written after the answer has gone out.
    await new Promise((resolve) => setTimeout(resolve, 500));
    const rows = await AuthAuditLog.findAll({ order: [['id', 'ASC']] });
    results.audit = rows
        .filter((row) => row.auth_method === 'app_token')
        .map((row) => ({
            type: row.event_type,
            user: row.user_id,
            ...JSON.parse(row.metadata),
        }));
    results.ids = { alice: alice.user.id };
    results.uids = { aliceTask: aliceTask.uid };
    results.tokenLogged = JSON.stringify(rows).includes(valid);

    process.stdout.write(`\nRESULT ${JSON.stringify(results)}\n`, () => {
        idServer.close();
        sequelize.close().finally(() => process.exit(0));
    });
}

main().catch((error) => {
    process.stderr.write(String(error && error.stack));
    process.exit(1);
});
