const path = require('path');
const { promisify } = require('util');
const execFile = promisify(require('child_process').execFile);

// The API for other Manatee ID projects, called over HTTP with tokens signed
// by a generated key (tests/helpers/connectApiCheck.js). All cases run once;
// each test looks at its own result.
describe('API for other Manatee ID projects', () => {
    let r;

    const run = async () => {
        const { stdout } = await execFile(
            process.execPath,
            [path.join(__dirname, '../helpers/connectApiCheck.js')],
            { env: process.env, timeout: 90000, maxBuffer: 64 * 1024 * 1024 }
        );
        const line = stdout.split('\n').find((l) => l.startsWith('RESULT '));
        return JSON.parse(line.slice('RESULT '.length));
    };

    beforeAll(async () => {
        r = await run();
    }, 100000);

    it("answers a valid token with the user's own open tasks", () => {
        expect(r.valid.status).toBe(200);
        expect(r.valid.body.tasks.map((t) => t.name)).toEqual(['Buy flour']);
        expect(r.valid.body.pagination).toEqual({
            total: 1,
            limit: 50,
            offset: 0,
            has_more: false,
        });
        expect(Object.keys(r.valid.body.tasks[0]).sort()).toEqual([
            'completed_at',
            'created_at',
            'due_date',
            'due_time',
            'name',
            'note',
            'priority',
            'project',
            'status',
            'tags',
            'uid',
            'updated_at',
        ]);
    });

    it('gives one task with its subtasks, and filters the list', () => {
        expect(r.getOwn.status).toBe(200);
        expect(r.getOwn.body.project.name).toBe('Kitchen');
        expect(r.getOwn.body.subtasks.map((t) => t.name)).toEqual([
            'Strong flour',
        ]);
        expect(r.statusAll.body.tasks.map((t) => t.name).sort()).toEqual([
            'Buy flour',
            'Finished',
        ]);
        expect(r.ownProject.body.tasks).toHaveLength(1);
        expect(r.otherProject.body.tasks).toHaveLength(0);
    });

    it('asks for a token when there is none', () => {
        expect(r.noToken.status).toBe(401);
        expect(r.noToken.body.error).toBe('missing_token');
        expect(r.noToken.authenticate).toBe('Bearer');
    });

    it.each([
        ['a string that is no token', 'garbage'],
        ['an API key', 'apiKey'],
        ['the wrong issuer', 'wrongIssuer'],
        ['an issuer that is not listed', 'unlistedIssuer'],
        ['an expired token', 'expired'],
        ['a token that never expires', 'noExpiry'],
        ['a token that is not valid yet', 'notYetValid'],
        ['a token for another app', 'wrongAudience'],
        ['a token for no app', 'noAudience'],
        ['a signature by another key', 'wrongKey'],
        ['a shared-secret signature', 'sharedSecret'],
        ['an unsigned token', 'algNone'],
        ['a token that names no client', 'noClient'],
        ['a token that names two clients', 'conflictingClient'],
    ])('refuses %s with 401', (_, name) => {
        expect(r[name].status).toBe(401);
        expect(r[name].body.error).toBe('invalid_token');
        expect(r[name].authenticate).toContain('error="invalid_token"');
    });

    it.each(['missingScope', 'noScopeClaim', 'similarScope'])(
        'refuses a token without the scope (%s) with 403',
        (name) => {
            expect(r[name].status).toBe(403);
            expect(r[name].body.error).toBe('insufficient_scope');
            expect(r[name].authenticate).toContain('scope="tududi:tasks.read"');
        }
    );

    it('keeps reading and creating apart', () => {
        expect(r.createReadOnly.status).toBe(403);
        expect(r.createReadOnly.authenticate).toContain(
            'scope="tududi:tasks.create"'
        );
    });

    it('refuses clients that are not trusted, and everyone when none are', () => {
        expect(r.untrustedClient.status).toBe(403);
        expect(r.untrustedClient.body.error).toBe('untrusted_client');
        expect(r.noTrustedClients.status).toBe(404);
        expect(r.noTrustedClients.body.error).toBe('not_enabled');
    });

    it('matches the user by subject at Manatee ID, never by email', () => {
        expect(r.unknownUser.status).toBe(403);
        expect(r.unknownUser.body.error).toBe('account_not_linked');
        expect(r.otherProviderUser.body.error).toBe('account_not_linked');
        expect(r.suspended.status).toBe(403);
        expect(r.suspended.body.error).toBe('account_suspended');
    });

    it("never reaches another user's data", () => {
        expect(r.otherTask.status).toBe(404);
        expect(r.otherTask.body.error).toBe('not_found');
        expect(r.userInQuery.status).toBe(400);
        expect(r.createForOther.status).toBe(400);
        expect(r.bobTasks).toBe(1);
    });

    it("does not open the app's own API", () => {
        expect(r.unknownPath.status).toBe(404);
        expect(r.fullApi.status).toBe(401);
        expect(r.fullApiWithAudience.status).toBe(401);
        expect(r.fullApiOwnToken.status).toBe(200);
    });

    it('creates a task for the user in the token', () => {
        expect(r.create.status).toBe(201);
        expect(r.create.body).toMatchObject({
            name: 'Order labels',
            note: 'Two rolls',
            due_date: '2027-01-15',
            due_time: '09:30',
            priority: 'high',
            status: 'not_started',
        });
        expect(r.createOwner).toBe(true);
    });

    it('checks the input', () => {
        for (const name of ['badLimit', 'createNoName', 'createBadDate']) {
            expect(r[name].status).toBe(400);
            expect(r[name].body.error).toBe('invalid_request');
        }
    });

    it("says when the keys can't be fetched", () => {
        expect(r.providerDown.status).toBe(503);
        expect(r.providerDown.body.error).toBe('temporarily_unavailable');
    });

    it('limits each app and user on their own', () => {
        expect(r.lastAllowed).toBe(200);
        expect(r.rateLimited.status).toBe(429);
        expect(r.rateLimited.body.error).toBe('rate_limited');
        expect(r.otherUserNotLimited.status).toBe(200);
    });

    it('logs who called, for whom and what, without the token', () => {
        expect(r.audit[0]).toEqual({
            type: 'app_api_call',
            user: r.ids.alice,
            name: 'printscrip-client',
            action: 'tasks.list',
            status: 200,
        });
        expect(r.audit).toContainEqual({
            type: 'app_api_refused',
            user: r.ids.alice,
            name: 'printscrip-client',
            action: 'tasks.list',
            status: 403,
            code: 'insufficient_scope',
        });
        expect(r.audit).toContainEqual(
            expect.objectContaining({
                type: 'app_api_refused',
                name: 'unknown-client',
                code: 'untrusted_client',
            })
        );
        expect(r.audit).toContainEqual(
            expect.objectContaining({
                type: 'app_api_call',
                action: 'tasks.create',
                status: 201,
            })
        );
        expect(r.tokenLogged).toBe(false);
    });
});
