'use strict';

const cron = require('node-cron');
const client = require('./client');
const contacts = require('./contacts');
const sync = require('./sync');
const { getConfig } = require('../../config/config');
const { withJobLock } = require('../../services/jobLock');
const { logError } = require('../../services/logService');

// Google can call a server when something changes, but only at a public
// HTTPS address. Asking every few minutes also works on a home network.
const EVERY_FIVE_MINUTES = '*/5 * * * *';
const EVERY_NIGHT = '23 4 * * *';

let job = null;

function start() {
    if (job || getConfig().disableScheduler || !client.isConfigured()) return;
    job = cron.schedule(EVERY_FIVE_MINUTES, () =>
        withJobLock('google-calendar-sync', sync.syncAllAccounts).catch((err) =>
            logError('Google Calendar sync failed', err)
        )
    );
    cron.schedule(EVERY_NIGHT, () =>
        withJobLock('google-contacts-refresh', contacts.refreshAll).catch(
            (err) => logError('Google Contacts refresh failed', err)
        )
    );
}

module.exports = { start };
