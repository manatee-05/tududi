const axios = require('axios');
const request = require('supertest');
const app = require('../../app');
const { getConfig } = require('../../config/config');
const {
    CalendarFeed,
    GoogleAccount,
    GoogleCalendar,
    GoogleEvent,
} = require('../../models');
const secretCipher = require('../../shared/crypto/secretCipher');
const sync = require('../../modules/google-calendar/sync');
const { createTestUser } = require('../helpers/testUtils');
const { FakeGoogle } = require('../helpers/fakeGoogle');

const ZONE = 'America/New_York';

describe('Google Calendar', () => {
    let agent, google, user;

    const login = async (email) => {
        const session = request.agent(app);
        await session
            .post('/api/login')
            .send({ email, password: 'password123' });
        return session;
    };

    beforeEach(async () => {
        process.env.TUDUDI_ENCRYPTION_KEY = 'test-key';
        Object.assign(getConfig().googleCalendar, {
            clientId: 'client',
            clientSecret: 'secret',
        });
        google = new FakeGoogle();
        google.addCalendar('dana@example.com', {
            summary: 'Dana',
            primary: true,
        });
        google.addCalendar('school', { summary: 'School' });
        google.addCalendar('holidays', {
            summary: 'Holidays',
            accessRole: 'reader',
        });
        const answer = async (config) => google.handle(config);
        jest.spyOn(axios, 'request').mockImplementation(answer);
        jest.spyOn(axios, 'post').mockImplementation((url, data) =>
            answer({ method: 'POST', url, data })
        );
        user = await createTestUser({
            email: 'dana@example.com',
            timezone: ZONE,
        });
        agent = await login('dana@example.com');
    });

    afterEach(() => {
        Object.assign(getConfig().googleCalendar, {
            clientId: null,
            clientSecret: null,
        });
        delete process.env.TUDUDI_ENCRYPTION_KEY;
    });

    const startLink = async (session = agent) => {
        const res = await session.post('/api/google-calendar/link');
        return new URL(res.body.url).searchParams;
    };
    const finishLink = (state, session = agent, extra = 'code=abc') =>
        session.get(`/api/google-calendar/callback?state=${state}&${extra}`);
    const linkAccount = async () => {
        const res = await finishLink((await startLink()).get('state'));
        await sync.syncAccount(await GoogleAccount.findOne());
        return res;
    };
    const overview = async () => (await agent.get('/api/google-calendar')).body;
    const calendarNamed = async (name) =>
        (await overview()).calendars.find((row) => row.name === name);
    const eventsBetween = async (start, end = start) =>
        (
            await agent.get(
                `/api/calendar-feeds/events?start=${start}&end=${end}`
            )
        ).body.events;
    const timed = (date, from, to) => ({
        start: { dateTime: `${date}T${from}:00-05:00`, timeZone: ZONE },
        end: { dateTime: `${date}T${to}:00-05:00`, timeZone: ZONE },
    });

    describe('linking', () => {
        it('asks for offline access and only the calendar permissions', async () => {
            const params = await startLink();
            expect(params.get('access_type')).toBe('offline');
            expect(params.get('code_challenge_method')).toBe('S256');
            expect(params.get('scope')).toContain('auth/calendar.events');
            expect(params.get('scope')).not.toMatch(/auth\/calendar(\s|$)/);
        });

        it('lists every calendar and uses only the main one', async () => {
            const res = await linkAccount();
            expect(res.headers.location).toMatch(
                /\/profile\?section=calendars&google=linked$/
            );
            const { account, calendars } = await overview();
            expect(account).toEqual({
                email: 'dana@example.com',
                needs_relink: false,
            });
            expect(
                calendars.map((row) => [row.name, row.selected, row.is_default])
            ).toEqual([
                ['Dana', true, true],
                ['Holidays', false, false],
                ['School', false, false],
            ]);
        });

        it('keeps the tokens encrypted', async () => {
            await linkAccount();
            const account = await GoogleAccount.findOne();
            expect(account.refresh_token_encrypted).not.toContain('refresh');
            expect(secretCipher.decrypt(account.refresh_token_encrypted)).toBe(
                'refresh'
            );
        });

        it('refuses to finish for a different person, and only works once', async () => {
            await createTestUser({ email: 'sam@example.com' });
            const other = await login('sam@example.com');
            const state = (await startLink()).get('state');
            const stolen = await finishLink(state, other);
            expect(stolen.headers.location).toContain('google=expired');
            expect(await GoogleAccount.count()).toBe(0);

            await finishLink(state);
            const again = await finishLink(state);
            expect(again.headers.location).toContain('google=expired');
        });

        it('says so when a permission was left unticked', async () => {
            google.scope = 'openid email';
            const res = await finishLink((await startLink()).get('state'));
            expect(res.headers.location).toContain('google=permission');
            expect(await GoogleAccount.count()).toBe(0);
        });

        it('deletes the copies when unlinked', async () => {
            google.put('dana@example.com', {
                summary: 'Dentist',
                ...timed('2027-01-05', '09:00', '10:00'),
            });
            await linkAccount();
            expect(await GoogleEvent.count()).toBe(1);
            await agent.delete('/api/google-calendar').expect(204);
            expect(await GoogleEvent.count()).toBe(0);
            expect(await GoogleCalendar.count()).toBe(0);
            expect((await overview()).account).toBeNull();
            expect(
                google.requests.some(({ url }) => url.endsWith('/revoke'))
            ).toBe(true);
        });

        it('asks to link again when Google drops the link', async () => {
            await linkAccount();
            google.expiredTokens = true;
            google.refreshFails = true;
            const res = await agent.post('/api/google-calendar/sync');
            expect(res.status).toBe(200);
            expect(res.body.account.needs_relink).toBe(true);
        });

        it('renews a token Google no longer accepts', async () => {
            await linkAccount();
            google.expiredTokens = true;
            const res = await agent.post('/api/google-calendar/sync');
            expect(res.body.account.needs_relink).toBe(false);
        });

        it('is hidden until the server has a Google client', async () => {
            getConfig().googleCalendar.clientId = null;
            expect(await overview()).toEqual({
                configured: false,
                account: null,
                calendars: [],
            });
            expect((await agent.post('/api/google-calendar/link')).status).toBe(
                400
            );
        });
    });

    describe('choosing calendars', () => {
        beforeEach(async () => {
            google.put('school', {
                summary: 'Exam',
                ...timed('2027-01-05', '13:00', '15:00'),
            });
            await linkAccount();
        });

        const change = async (name, body) => {
            const { uid } = await calendarNamed(name);
            return agent
                .patch(`/api/google-calendar/calendars/${uid}`)
                .send(body);
        };

        it('copies a calendar when it is turned on and forgets it when off', async () => {
            expect(await eventsBetween('2027-01-05')).toEqual([]);
            await change('School', { selected: true });
            const [exam] = await eventsBetween('2027-01-05');
            expect(exam).toMatchObject({
                title: 'Exam',
                source: 'google',
                feed_name: 'School',
                busy: true,
                can_edit: true,
                start_minute: 780,
                end_minute: 900,
            });
            await change('School', { selected: false });
            expect(await eventsBetween('2027-01-05')).toEqual([]);
            expect(await GoogleEvent.count()).toBe(0);
        });

        it('can leave a calendar out of busy time', async () => {
            await change('School', { selected: true, counts_as_busy: false });
            expect((await eventsBetween('2027-01-05'))[0].busy).toBe(false);
        });

        it('moves the default, but never to a calendar that is view only', async () => {
            await change('School', { selected: true, is_default: true });
            expect((await calendarNamed('Dana')).is_default).toBe(false);
            const refused = await change('Holidays', {
                selected: true,
                is_default: true,
            });
            expect(refused.status).toBe(400);
            await change('School', { selected: false });
            expect((await calendarNamed('Dana')).is_default).toBe(true);
        });

        it('points out a read-only link to the same calendar', async () => {
            const feed = await CalendarFeed.create({
                user_id: user.id,
                name: 'Old link',
                url_host: 'calendar.google.com',
                url_encrypted: secretCipher.encrypt(
                    'https://calendar.google.com/calendar/ical/dana%40example.com/private-1/basic.ics'
                ),
            });
            expect((await calendarNamed('Dana')).duplicate_feed_uid).toBe(
                feed.uid
            );
        });

        it("cannot be changed through someone else's account", async () => {
            const { uid } = await calendarNamed('School');
            await createTestUser({ email: 'sam@example.com' });
            const other = await login('sam@example.com');
            const res = await other
                .patch(`/api/google-calendar/calendars/${uid}`)
                .send({ selected: true });
            expect(res.status).toBe(404);
        });
    });

    it('leaves the calendars of a suspended account alone', async () => {
        await linkAccount();
        axios.request.mockClear();

        await user.update({ suspended_at: new Date() });
        await sync.syncAllAccounts();
        expect(axios.request).not.toHaveBeenCalled();

        await user.update({ suspended_at: null });
        await sync.syncAllAccounts();
        expect(axios.request).toHaveBeenCalled();
    });

    describe('changes made in Google', () => {
        const weekly = {
            summary: 'Choir',
            ...timed('2027-01-05', '19:00', '20:30'),
            recurrence: ['RRULE:FREQ=WEEKLY;BYDAY=TU'],
        };
        const resync = () => agent.post('/api/google-calendar/sync');

        it('asks only for changes after the first copy', async () => {
            const event = google.put('dana@example.com', {
                summary: 'Lunch',
                ...timed('2027-01-06', '12:00', '13:00'),
            });
            await linkAccount();
            expect((await resync()).body.changed).toBe(false);

            google.put('dana@example.com', { ...event, summary: 'Late lunch' });
            expect((await resync()).body.changed).toBe(true);
            expect(google.requests.at(-1).params.syncToken).toBeTruthy();
            expect((await eventsBetween('2027-01-06'))[0].title).toBe(
                'Late lunch'
            );

            google.drop('dana@example.com', event.id);
            await resync();
            expect(await eventsBetween('2027-01-06')).toEqual([]);
        });

        it('starts over when the token is too old', async () => {
            await linkAccount();
            await GoogleCalendar.update(
                { sync_token: 'too-old' },
                { where: { is_primary: true } }
            );
            google.put('dana@example.com', {
                summary: 'New',
                ...timed('2027-01-06', '12:00', '13:00'),
            });
            await resync();
            expect(await eventsBetween('2027-01-06')).toHaveLength(1);
        });

        it('expands a series with a moved and a cancelled occurrence', async () => {
            const series = google.put('dana@example.com', weekly);
            const [, second, third] = google.instances(
                'dana@example.com',
                series.id
            );
            google.put('dana@example.com', {
                ...second,
                ...timed('2027-01-13', '18:00', '19:00'),
            });
            google.put('dana@example.com', third);
            google.drop('dana@example.com', third.id);
            await linkAccount();

            const events = await eventsBetween('2027-01-01', '2027-01-31');
            expect(
                events.map((event) => [event.date, event.start_minute])
            ).toEqual([
                ['2027-01-05', 1140],
                ['2027-01-13', 1080],
                ['2027-01-26', 1140],
            ]);
            expect(events[0]).toMatchObject({
                event_id: series.id,
                series_id: series.id,
                original_start: '2027-01-06T00:00:00.000Z',
            });
            expect(events[1].event_id).toBe(second.id);
        });

        it('shows an all-day event on its days only', async () => {
            google.put('dana@example.com', {
                summary: 'Trip',
                start: { date: '2027-02-10' },
                end: { date: '2027-02-12' },
            });
            await linkAccount();
            const events = await eventsBetween('2027-02-08', '2027-02-14');
            expect(events.map((event) => event.date)).toEqual([
                '2027-02-10',
                '2027-02-11',
            ]);
        });
    });

    describe('changes made in Tasks', () => {
        const DAY = '2027-03-02';
        let calendar;

        beforeEach(async () => {
            await linkAccount();
            calendar = await calendarNamed('Dana');
        });

        const add = (body) =>
            agent.post('/api/google-calendar/events').send({
                calendar_uid: calendar.uid,
                title: 'Study group',
                start: `${DAY}T15:00`,
                end: `${DAY}T16:00`,
                ...body,
            });
        const path = (eventId) =>
            `/api/google-calendar/calendars/${calendar.uid}/events/${eventId}`;
        const stored = (id) => google.events.get('dana@example.com').get(id);

        it('adds a timed and an all-day event', async () => {
            const res = await add({ location: 'Library' });
            expect(res.status).toBe(201);
            expect(stored(res.body.event_id)).toMatchObject({
                summary: 'Study group',
                location: 'Library',
                start: { dateTime: `${DAY}T15:00:00-05:00`, timeZone: ZONE },
            });
            await add({
                title: 'Break',
                all_day: true,
                start: '2027-03-08',
                end: '2027-03-12',
            });
            const days = await eventsBetween('2027-03-01', '2027-03-31');
            expect(days.filter((e) => e.title === 'Break')).toHaveLength(5);
            expect(days.find((e) => e.title === 'Study group').date).toBe(DAY);
        });

        it('refuses a calendar that is view only, and a backwards time', async () => {
            const holidays = await calendarNamed('Holidays');
            await agent
                .patch(`/api/google-calendar/calendars/${holidays.uid}`)
                .send({ selected: true });
            const refused = await add({ calendar_uid: holidays.uid });
            expect(refused.status).toBe(403);
            expect((await add({ end: `${DAY}T14:00` })).status).toBe(400);
        });

        it('changes and deletes an event', async () => {
            const { event_id: id } = (await add()).body;
            const [event] = await eventsBetween(DAY);
            const res = await agent.patch(path(id)).send({
                etag: event.etag,
                title: 'Study group (room 2)',
                start: `${DAY}T16:00`,
                end: `${DAY}T17:30`,
            });
            expect(res.status).toBe(200);
            const [changed] = await eventsBetween(DAY);
            expect(changed).toMatchObject({
                title: 'Study group (room 2)',
                start_minute: 960,
                end_minute: 1050,
            });
            await agent
                .delete(path(id))
                .send({ etag: changed.etag })
                .expect(204);
            expect(await eventsBetween(DAY)).toEqual([]);
        });

        it("keeps Google's version when the event changed there meanwhile", async () => {
            const { event_id: id } = (await add()).body;
            const [event] = await eventsBetween(DAY);
            google.put('dana@example.com', {
                ...stored(id),
                summary: 'Changed on the phone',
            });
            const res = await agent
                .patch(path(id))
                .send({ etag: event.etag, title: 'Changed here' });
            expect(res.status).toBe(409);
            expect((await eventsBetween(DAY))[0].title).toBe(
                'Changed on the phone'
            );
        });

        describe('a weekly series', () => {
            let events;

            beforeEach(async () => {
                await add({
                    title: 'Lab',
                    repeat: { frequency: 'weekly', days: ['TH'] },
                });
                events = await eventsBetween('2027-03-01', '2027-03-14');
            });

            const edit = (event, body) =>
                agent.patch(path(event.event_id)).send({
                    etag: event.etag,
                    original_start: event.original_start,
                    from_start: event.start,
                    ...body,
                });
            const times = async () =>
                (await eventsBetween('2027-03-01', '2027-03-21')).map(
                    (event) => [event.date.slice(5), event.start_minute]
                );

            it('happens on the chosen days and the day it starts', () => {
                expect(events.map((event) => event.date)).toEqual([
                    '2027-03-02',
                    '2027-03-04',
                    '2027-03-09',
                    '2027-03-11',
                ]);
            });

            it('moves one occurrence', async () => {
                const res = await edit(events[1], {
                    scope: 'one',
                    start: '2027-03-05T10:00',
                    end: '2027-03-05T11:00',
                });
                expect(res.status).toBe(200);
                expect((await times()).slice(0, 3)).toEqual([
                    ['03-02', 900],
                    ['03-05', 600],
                    ['03-09', 900],
                ]);
            });

            // The clocks change on March 14, so this also covers a new time
            // that is an hour apart in UTC from one week to the next.
            it('moves the whole series to a new time', async () => {
                await edit(events[2], {
                    scope: 'all',
                    start: '2027-03-09T17:00',
                    end: '2027-03-09T18:00',
                });
                expect(await times()).toEqual([
                    ['03-02', 1020],
                    ['03-04', 1020],
                    ['03-09', 1020],
                    ['03-11', 1020],
                    ['03-16', 1020],
                    ['03-18', 1020],
                ]);
            });

            it('moves the whole series to other days', async () => {
                await edit(events[2], {
                    scope: 'all',
                    start: '2027-03-10T15:00',
                    end: '2027-03-10T16:00',
                });
                expect((await times()).map(([date]) => date)).toEqual([
                    '03-03',
                    '03-05',
                    '03-10',
                    '03-12',
                    '03-17',
                    '03-19',
                ]);
            });

            it('deletes one occurrence, then the series', async () => {
                const remove = (event, scope) =>
                    agent.delete(path(event.event_id)).send({
                        etag: event.etag,
                        original_start: event.original_start,
                        scope,
                    });
                await remove(events[0], 'one').expect(204);
                expect((await times())[0]).toEqual(['03-04', 900]);
                const [left] = await eventsBetween('2027-03-04');
                await remove(left, 'all').expect(204);
                expect(await times()).toEqual([]);
            });

            it('needs to know whether one or all of them are meant', async () => {
                const res = await edit(events[0], { title: 'X' });
                expect(res.status).toBe(400);
            });

            it('describes the rule for the form', async () => {
                const res = await agent.get(path(events[0].event_id));
                expect(res.body.repeat).toEqual({
                    frequency: 'weekly',
                    interval: 1,
                    days: ['TU', 'TH'],
                    until: null,
                    count: null,
                });
            });
        });

        it('emails guests only when asked to, and keeps their answers', async () => {
            const sent = () =>
                google.requests
                    .filter(({ params }) => params?.sendUpdates)
                    .at(-1).params.sendUpdates;
            const { event_id: id } = (
                await add({ guests: ['Sam@example.com'] })
            ).body;
            expect(sent()).toBe('none');
            google.put('dana@example.com', {
                ...stored(id),
                attendees: [
                    { email: 'sam@example.com', responseStatus: 'accepted' },
                ],
            });
            await agent.post('/api/google-calendar/sync');
            const [event] = await eventsBetween(DAY);
            await agent.patch(path(id)).send({
                etag: event.etag,
                guests: ['sam@example.com', 'lee@example.com'],
                notify_guests: true,
            });
            expect(sent()).toBe('all');
            expect(stored(id).attendees).toEqual([
                { email: 'sam@example.com', responseStatus: 'accepted' },
                { email: 'lee@example.com' },
            ]);
        });
    });
});
