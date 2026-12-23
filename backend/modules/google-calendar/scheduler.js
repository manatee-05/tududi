'use strict';

const cron = require('node-cron');
const client = require('./client');
const sync = require('./sync');
const { getConfig } = require('../../config/config');
const { withJobLock } = require('../../services/jobLock');
const { logError } = require('../../services/logService');

// Google can call a server when something changes, but only at a public
// HTTPS address. Asking every few minutes also works on a home network.
const EVERY_FIVE_MINUTES = '*/5 * * * *';

let job = null;

function start() {
    if (job || getConfig().disableScheduler || !client.isConfigured()) return;
    job = cron.schedule(EVERY_FIVE_MINUTES, () =>
        withJobLock('google-calendar-sync', sync.syncAllAccounts).catch((err) =>
            logError('Google Calendar sync failed', err)
        )
    );
}

module.exports = { start };
