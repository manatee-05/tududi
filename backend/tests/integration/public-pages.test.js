const fs = require('fs');
const os = require('os');
const path = require('path');
const request = require('supertest');
const app = require('../../app');
const { getConfig } = require('../../config/config');
const { createTestUser } = require('../helpers/testUtils');

describe('Public pages', () => {
    const config = getConfig();
    const legal = { ...config.legal };
    const google = { ...config.googleCalendar };
    let dir;

    const write = (name, text) => {
        const file = path.join(dir, `${name}.md`);
        fs.writeFileSync(file, text);
        config.legal[`${name}File`] = file;
    };

    beforeEach(() => {
        dir = fs.mkdtempSync(path.join(os.tmpdir(), 'policies-'));
        Object.assign(config.legal, {
            privacyFile: null,
            termsFile: null,
            privacyUrl: null,
            termsUrl: null,
        });
        Object.assign(config.googleCalendar, {
            clientId: null,
            clientSecret: null,
        });
    });

    afterEach(() => fs.rmSync(dir, { recursive: true }));

    afterAll(() => {
        Object.assign(config.legal, legal);
        Object.assign(config.googleCalendar, google);
    });

    it('names and describes the app at / without scripts', async () => {
        const res = await request(app).get('/');

        expect(res.status).toBe(200);
        expect(res.headers['cache-control']).toBe('no-store');
        expect(res.text).toMatch(/<h1[^>]*>[\s\S]*Tasks\s*<\/h1>/);
        expect(res.text).toContain('Tasks is a planner');
        expect(res.text).toContain('href="./login"');
        expect(res.text).toContain('https://github.com/chrisvel/tududi');
        expect(res.text).not.toContain('<script');
        expect(res.text).not.toContain('Google');
        expect(res.text).not.toContain('Privacy Policy');
    });

    it('says how Google data is used once linking is set up', async () => {
        Object.assign(config.googleCalendar, {
            clientId: 'id',
            clientSecret: 'secret',
        });
        const res = await request(app).get('/');
        expect(res.text).toContain('Google Calendar and Contacts');
    });

    it('opens the app at / for someone signed in', async () => {
        await createTestUser({ email: 'public-pages@example.com' });
        const agent = request.agent(app);
        await agent
            .post('/api/login')
            .send({
                email: 'public-pages@example.com',
                password: 'password123',
            })
            .expect(200);

        const res = await agent.get('/');
        expect(res.text).toContain('id="root"');
    });

    it('serves the policies and links them', async () => {
        write(
            'privacy',
            '# Privacy Policy\n\nKept by **Ada**.\n\n<script>x</script>'
        );
        write('terms', '# Terms of Service\n\nBe kind.');

        const home = await request(app).get('/');
        expect(home.text).toContain('href="./privacy"');
        expect(home.text).toContain('href="./terms"');

        const privacy = await request(app).get('/privacy');
        expect(privacy.status).toBe(200);
        expect(privacy.text).toContain('<strong>Ada</strong>');
        expect(privacy.text).not.toContain('<script');

        const terms = await request(app).get('/terms/');
        expect(terms.text).toContain('Be kind.');
        expect(terms.text).toContain('href="../"');

        const { body } = await request(app)
            .get('/api/config')
            .set('Host', 'tasks.example.com');
        expect(body.legal.privacy_url).toMatch(/^https?:\/\/.+\/privacy$/);
        expect(body.legal.terms_url).toMatch(/^https?:\/\/.+\/terms$/);
    });

    it('shows an edited policy without a restart', async () => {
        write('privacy', '# Privacy Policy\n\nOld.');
        await request(app).get('/privacy');
        write('privacy', '# Privacy Policy\n\nNew wording.');
        const res = await request(app).get('/privacy');
        expect(res.text).toContain('New wording.');
    });

    it('holds back a policy with gaps or without a file', async () => {
        write(
            'privacy',
            '# Privacy Policy\n\nTasks is run by **[LEGAL NAME]**.'
        );
        config.legal.termsFile = path.join(dir, 'missing.md');

        const home = await request(app).get('/');
        expect(home.text).not.toContain('Privacy Policy');
        expect(home.text).not.toContain('Terms of Service');
        const privacy = await request(app).get('/privacy');
        expect(privacy.text).not.toContain('LEGAL NAME');
        const { body } = await request(app).get('/api/config');
        expect(body.legal).toEqual({ privacy_url: null, terms_url: null });
    });

    it('links the address the operator set over the file', async () => {
        write('privacy', '# Privacy Policy\n\nText.');
        config.legal.privacyUrl = 'https://example.com/privacy';
        const home = await request(app).get('/');
        expect(home.text).toContain('href="https://example.com/privacy"');
    });
});
