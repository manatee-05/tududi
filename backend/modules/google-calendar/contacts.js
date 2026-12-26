'use strict';

// Birthdays from Google Contacts. Reading contacts is a permission of its
// own, asked for on the People page. Google's list is only looked at: what is
// kept is the name and birthday of the contacts a person chose.

const client = require('./client');
const repository = require('./repository');
const birthdays = require('../people/birthday');
const peopleRepository = require('../people/repository');
const { ConflictError, ValidationError } = require('../../shared/errors');
const { logError } = require('../../services/logService');

const PAGE_SIZE = 1000;
const MAX_PAGES = 20;
const MAX_CHOSEN = 1000;

const canRead = (account) =>
    !!account && account.scopes.split(' ').includes(client.CONTACTS_SCOPE);

async function status(userId) {
    if (!client.isConfigured()) {
        return { configured: false, linked: false, allowed: false };
    }
    const account = await repository.findAccount(userId);
    return {
        configured: true,
        linked: !!account && !account.needs_relink,
        allowed: canRead(account) && !account.needs_relink,
    };
}

async function requireAccount(userId) {
    const account = client.isConfigured()
        ? await repository.findAccount(userId)
        : null;
    if (!canRead(account)) {
        throw new ConflictError('Google Contacts is not linked');
    }
    return account;
}

function readContact(entry) {
    const main = (list) =>
        list?.find((item) => item.metadata?.primary) || list?.[0];
    const name = main(entry.names)?.displayName?.trim();
    const date = entry.birthdays?.find((item) => item.date?.month)?.date;
    const birthday =
        date?.day &&
        birthdays.format({ year: date.year, month: date.month, day: date.day });
    return name
        ? { id: entry.resourceName, name, birthday: birthday || null }
        : null;
}

// Every contact with a name, whether or not it has a birthday.
async function fetchContacts(account) {
    const contacts = [];
    let pageToken;
    for (let page = 0; page < MAX_PAGES; page++) {
        const data = await client.request(account, {
            url: `${client.PEOPLE_URL}/people/me/connections`,
            params: {
                personFields: 'names,birthdays',
                pageSize: PAGE_SIZE,
                ...(pageToken ? { pageToken } : {}),
            },
        });
        contacts.push(
            ...(data.connections || []).map(readContact).filter(Boolean)
        );
        pageToken = data.nextPageToken;
        if (!pageToken) return contacts;
    }
    // A list cut short would read as contacts that were deleted.
    throw new client.GoogleError('There are too many contacts to read');
}

async function list(userId) {
    const account = await requireAccount(userId);
    const [contacts, people] = await Promise.all([
        fetchContacts(account),
        peopleRepository.findFromGoogle(userId),
    ]);
    const chosen = new Set(people.map((person) => person.google_contact_id));
    return contacts
        .filter((contact) => contact.birthday)
        .map((contact) => ({ ...contact, selected: chosen.has(contact.id) }))
        .sort((a, b) => a.name.localeCompare(b.name));
}

async function addContact(userId, contact) {
    const fields = {
        birthday: contact.birthday,
        google_contact_id: contact.id,
    };
    const existing = await peopleRepository.findContactByName(
        userId,
        contact.name
    );
    if (existing && !existing.google_contact_id) {
        await peopleRepository.update(existing, fields);
        return;
    }
    // Names are unique here, and two contacts can share one.
    let name = contact.name;
    for (let n = 2; await peopleRepository.nameExists(userId, name); n++) {
        name = `${contact.name} (${n})`;
    }
    await peopleRepository.create({ user_id: userId, name, ...fields });
}

// Makes the given contacts the chosen ones. Someone left out stays on People
// and loses the birthday that came from Google.
async function choose(userId, ids) {
    if (
        !Array.isArray(ids) ||
        ids.length > MAX_CHOSEN ||
        ids.some((id) => typeof id !== 'string')
    ) {
        throw new ValidationError(
            `contacts must be a list of at most ${MAX_CHOSEN} ids`
        );
    }
    const account = await requireAccount(userId);
    const contacts = new Map(
        (await fetchContacts(account)).map((contact) => [contact.id, contact])
    );
    const wanted = new Set(ids);
    for (const person of await peopleRepository.findFromGoogle(userId)) {
        if (wanted.delete(person.google_contact_id)) continue;
        await peopleRepository.update(person, {
            google_contact_id: null,
            birthday: null,
        });
    }
    for (const id of wanted) {
        const contact = contacts.get(id);
        if (contact?.birthday) await addContact(userId, contact);
    }
    return list(userId);
}

async function refresh(account) {
    const people = await peopleRepository.findFromGoogle(account.user_id);
    if (people.length === 0) return;
    const contacts = new Map(
        (await fetchContacts(account)).map((contact) => [contact.id, contact])
    );
    for (const person of people) {
        const contact = contacts.get(person.google_contact_id);
        if (!contact) {
            // Deleted in Google: keep the birthday, stop following it.
            await peopleRepository.update(person, { google_contact_id: null });
        } else if (contact.birthday !== person.birthday) {
            await peopleRepository.update(person, {
                birthday: contact.birthday,
            });
        }
    }
}

async function refreshAll() {
    if (!client.isConfigured()) return;
    for (const account of await repository.findLinkedAccounts()) {
        if (!canRead(account)) continue;
        try {
            await refresh(account);
        } catch (err) {
            if (!(err instanceof client.NeedsRelinkError)) {
                logError(`Google Contacts refresh failed: ${err.message}`);
            }
        }
    }
}

// Stops reading contacts. The people and birthdays already here stay.
async function stop(userId) {
    const account = await repository.findAccount(userId);
    if (canRead(account)) {
        await account.update({
            scopes: account.scopes
                .split(' ')
                .filter((scope) => scope !== client.CONTACTS_SCOPE)
                .join(' '),
        });
    }
    await peopleRepository.forgetGoogle(userId);
}

module.exports = { canRead, status, list, choose, refresh, refreshAll, stop };
