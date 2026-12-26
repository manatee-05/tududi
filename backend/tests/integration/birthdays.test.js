const axios = require('axios');
const request = require('supertest');
const app = require('../../app');
const { getConfig } = require('../../config/config');
const { GoogleAccount, Notification, Person } = require('../../models');
const contacts = require('../../modules/google-calendar/contacts');
const sync = require('../../modules/google-calendar/sync');
const {
    checkBirthdayReminders,
} = require('../../modules/people/birthdayReminderService');
const { createTestUser } = require('../helpers/testUtils');
const { FakeGoogle } = require('../helpers/fakeGoogle');

const CONTACTS = 'https://www.googleapis.com/auth/contacts.readonly';

describe('Birthdays', () => {
    let agent, user;

    beforeEach(async () => {
        user = await createTestUser({
            email: 'dana@example.com',
            timezone: 'America/New_York',
        });
        agent = request.agent(app);
        await agent
            .post('/api/login')
            .send({ email: 'dana@example.com', password: 'password123' });
    });

    const add = async (fields) =>
        (await agent.post('/api/people').send(fields)).body.person;

    const eventsOn = async (start, end = start) =>
        (
            await agent.get(
                `/api/calendar-feeds/events?start=${start}&end=${end}`
            )
        ).body.events;

    it('saves a typed birthday and refuses an impossible one', async () => {
        const sam = await add({ name: 'Sam', birthday: '1990-01-03' });
        expect(sam).toMatchObject({
            birthday: '1990-01-03',
            birthday_from_google: false,
        });

        const bad = await agent
            .patch(`/api/people/${sam.uid}`)
            .send({ birthday: '1990-02-30' });
        expect(bad.status).toBe(400);
        const cleared = await agent
            .patch(`/api/people/${sam.uid}`)
            .send({ birthday: null });
        expect(cleared.body.person.birthday).toBeNull();
    });

    it('shows birthdays on the calendar, with an age when the year is known', async () => {
        await add({ name: 'Sam', birthday: '1990-01-03' });
        await add({ name: 'Kim', birthday: '--01-05' });

        const events = await eventsOn('2027-01-01', '2027-01-31');
        expect(events).toMatchObject([
            {
                title: 'Sam: birthday (37)',
                date: '2027-01-03',
                all_day: true,
                busy: false,
                can_edit: false,
                feed_uid: 'birthdays',
            },
            { title: 'Kim: birthday', date: '2027-01-05' },
        ]);
        const list = await agent.get('/api/calendar-feeds');
        expect(list.body.has_birthdays).toBe(true);
    });

    it('reminds once, from the chosen number of days before', async () => {
        await add({ name: 'Sam', birthday: '1990-01-10' });
        const remind = (time) => checkBirthdayReminders(new Date(time));

        await remind('2027-01-02T15:00:00Z');
        // 7 days before, but at 6 in the morning in New York.
        await remind('2027-01-03T11:00:00Z');
        expect(await Notification.count()).toBe(0);

        await remind('2027-01-03T14:00:00Z');
        await remind('2027-01-04T14:00:00Z');
        await remind('2027-01-10T14:00:00Z');
        const sent = await Notification.findAll();
        expect(sent.map((row) => row.message)).toEqual([
            "Sam's birthday is on Sunday, January 10. Turning 37.",
        ]);
    });

    it('never reminds when reminders are off', async () => {
        await add({ name: 'Sam', birthday: '--01-10' });
        const saved = await agent
            .patch('/api/profile')
            .send({ birthday_reminder_days: -1 });
        expect(saved.status).toBe(200);
        await checkBirthdayReminders(new Date('2027-01-10T15:00:00Z'));
        expect(await Notification.count()).toBe(0);
        const bad = await agent
            .patch('/api/profile')
            .send({ birthday_reminder_days: 90 });
        expect(bad.status).toBe(400);
    });

    describe('from Google Contacts', () => {
        let google;

        beforeEach(() => {
            process.env.TUDUDI_ENCRYPTION_KEY = 'test-key';
            Object.assign(getConfig().googleCalendar, {
                clientId: 'client',
                clientSecret: 'secret',
            });
            google = new FakeGoogle();
            google.addCalendar('dana@example.com', { primary: true });
            google.addContact('1', 'Sam Lee', { year: 1990, month: 1, day: 3 });
            google.addContact('2', 'Kim Park', { month: 1, day: 5 });
            google.addContact('3', 'No Date');
            const answer = async (config) => google.handle(config);
            jest.spyOn(axios, 'request').mockImplementation(answer);
            jest.spyOn(axios, 'post').mockImplementation((url, data) =>
                answer({ method: 'POST', url, data })
            );
        });

        afterEach(() => {
            Object.assign(getConfig().googleCalendar, {
                clientId: null,
                clientSecret: null,
            });
            delete process.env.TUDUDI_ENCRYPTION_KEY;
            jest.restoreAllMocks();
        });

        const link = async (body) => {
            const started = await agent
                .post('/api/google-calendar/link')
                .send(body);
            const url = new URL(started.body.url);
            const finished = await agent.get(
                `/api/google-calendar/callback?code=c&state=${url.searchParams.get('state')}`
            );
            return { url, location: finished.headers.location };
        };

        const linkContacts = async () => {
            await link();
            google.scope += ` ${CONTACTS}`;
            return link({ contacts: true });
        };

        const choose = (ids) =>
            agent
                .put('/api/google-calendar/contacts')
                .send({ contacts: ids.map((id) => `people/${id}`) });

        it('asks for contacts separately from the calendar', async () => {
            const early = await agent
                .post('/api/google-calendar/link')
                .send({ contacts: true });
            expect(early.status).toBe(400);

            const calendar = await link();
            expect(calendar.url.searchParams.get('scope')).not.toContain(
                'contacts'
            );
            const none = await agent.get('/api/google-calendar/contacts');
            expect(none.status).toBe(409);

            // The box for contacts was left empty on Google's page.
            const refused = await link({ contacts: true });
            expect(refused.url.searchParams.get('scope')).toContain(CONTACTS);
            expect(refused.location).toMatch(/\/people\?google=permission$/);

            google.scope += ` ${CONTACTS}`;
            const allowed = await link({ contacts: true });
            expect(allowed.location).toMatch(/\/people\?google=linked$/);
            const status = await agent.get(
                '/api/google-calendar/contacts/status'
            );
            expect(status.body).toEqual({
                configured: true,
                linked: true,
                allowed: true,
            });
        });

        it('refuses contacts of another Google account', async () => {
            await link();
            google.email = 'other@example.com';
            google.scope += ` ${CONTACTS}`;
            const { location } = await link({ contacts: true });
            expect(location).toMatch(/google=other_account$/);
            const account = await GoogleAccount.findOne();
            expect(account.email).toBe('dana@example.com');
        });

        it('keeps only the chosen contacts, and joins people by name', async () => {
            await linkContacts();
            const sam = await add({ name: 'sam lee', notes: 'Likes tea' });

            const offered = await agent.get('/api/google-calendar/contacts');
            expect(offered.body.contacts).toEqual([
                {
                    id: 'people/2',
                    name: 'Kim Park',
                    birthday: '--01-05',
                    selected: false,
                },
                {
                    id: 'people/1',
                    name: 'Sam Lee',
                    birthday: '1990-01-03',
                    selected: false,
                },
            ]);
            expect(await Person.count({ where: { name: 'Kim Park' } })).toBe(0);

            await choose(['1']);
            const joined = (await agent.get(`/api/people/${sam.uid}`)).body;
            expect(joined).toMatchObject({
                notes: 'Likes tea',
                birthday: '1990-01-03',
                birthday_from_google: true,
            });
            expect(joined).not.toHaveProperty('google_contact_id');

            await choose(['2']);
            const people = await Person.findAll({
                where: { user_id: user.id },
            });
            const birthdays = Object.fromEntries(
                people.map((person) => [person.name, person.birthday])
            );
            expect(birthdays).toMatchObject({
                'sam lee': null,
                'Kim Park': '--01-05',
            });
        });

        it('follows changes in Google until the birthday is typed over', async () => {
            await linkContacts();
            await choose(['1', '2']);
            google.addContact('1', 'Sam Lee', { year: 1991, month: 1, day: 4 });
            google.contacts = google.contacts.filter(
                (contact) => contact.resourceName !== 'people/2'
            );
            await contacts.refreshAll();

            const find = (name) => Person.findOne({ where: { name } });
            expect((await find('Sam Lee')).birthday).toBe('1991-01-04');
            // Deleted in Google, so kept as it was.
            expect(await find('Kim Park')).toMatchObject({
                birthday: '--01-05',
                google_contact_id: null,
            });

            const sam = await find('Sam Lee');
            await agent
                .patch(`/api/people/${sam.uid}`)
                .send({ birthday: '1991-01-05' });
            await contacts.refreshAll();
            expect((await find('Sam Lee')).birthday).toBe('1991-01-05');
        });

        it('stops reading contacts and keeps the birthdays', async () => {
            await linkContacts();
            await choose(['1']);
            const stopped = await agent.delete('/api/google-calendar/contacts');
            expect(stopped.status).toBe(204);
            const list = await agent.get('/api/google-calendar/contacts');
            expect(list.status).toBe(409);
            const sam = await Person.findOne({ where: { name: 'Sam Lee' } });
            expect(sam).toMatchObject({
                birthday: '1990-01-03',
                google_contact_id: null,
            });
            // The calendar is still linked.
            const overview = await agent.get('/api/google-calendar');
            expect(overview.body.account.email).toBe('dana@example.com');
        });

        it("hides Google's own entry for a birthday that is here", async () => {
            const allDay = (summary) => ({
                summary,
                eventType: 'birthday',
                start: { date: '2027-01-03' },
                end: { date: '2027-01-04' },
            });
            google.put('dana@example.com', allDay("Sam Lee's birthday"));
            google.put('dana@example.com', allDay("Alex's birthday"));
            await linkContacts();
            await sync.syncAccount(await GoogleAccount.findOne());
            await choose(['1']);

            const events = await eventsOn('2027-01-03');
            expect(events.map((event) => event.title).sort()).toEqual([
                "Alex's birthday",
                'Sam Lee: birthday (37)',
            ]);
        });
    });
});
