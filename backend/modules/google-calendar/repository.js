'use strict';

const { Op } = require('sequelize');
const {
    CalendarFeed,
    GoogleAccount,
    GoogleCalendar,
    GoogleEvent,
    User,
    sequelize,
} = require('../../models');

class GoogleCalendarRepository {
    findAccount(userId) {
        return GoogleAccount.findOne({ where: { user_id: userId } });
    }

    // The accounts the background jobs read. A suspended person's Google
    // account is left alone until they are reactivated.
    findLinkedAccounts() {
        return GoogleAccount.findAll({
            where: { needs_relink: false },
            include: [
                {
                    model: User,
                    as: 'User',
                    attributes: [],
                    where: { suspended_at: null },
                },
            ],
        });
    }

    async saveAccount(userId, values) {
        const account = await this.findAccount(userId);
        if (account) return account.update(values);
        return GoogleAccount.create({ user_id: userId, ...values });
    }

    async deleteAccount(account) {
        await sequelize.transaction(async (transaction) => {
            const calendars = await GoogleCalendar.findAll({
                where: { google_account_id: account.id },
                attributes: ['id'],
                transaction,
            });
            await GoogleEvent.destroy({
                where: {
                    google_calendar_id: calendars.map((row) => row.id),
                },
                transaction,
            });
            await GoogleCalendar.destroy({
                where: { google_account_id: account.id },
                transaction,
            });
            await account.destroy({ transaction });
        });
    }

    findCalendars(accountId, where = {}) {
        return GoogleCalendar.findAll({
            where: { google_account_id: accountId, ...where },
            order: [
                ['is_primary', 'DESC'],
                ['name', 'ASC'],
            ],
        });
    }

    findCalendar(accountId, uid) {
        return GoogleCalendar.findOne({
            where: { google_account_id: accountId, uid },
        });
    }

    createCalendar(accountId, values) {
        return GoogleCalendar.create({
            google_account_id: accountId,
            ...values,
        });
    }

    async setDefaultCalendar(calendar) {
        await sequelize.transaction(async (transaction) => {
            await GoogleCalendar.update(
                { is_default: false },
                {
                    where: { google_account_id: calendar.google_account_id },
                    transaction,
                }
            );
            await calendar.update({ is_default: true }, { transaction });
        });
    }

    async deleteCalendar(calendar) {
        await this.clearEvents(calendar);
        await calendar.destroy();
    }

    // Forgets a calendar's events, and the token that says what changed.
    async clearEvents(calendar, options = {}) {
        await GoogleEvent.destroy({
            where: { google_calendar_id: calendar.id },
            ...options,
        });
        await calendar.update(
            { sync_token: null, last_synced_at: null },
            options
        );
    }

    async upsertEvents(calendar, rows, options = {}) {
        await GoogleEvent.bulkCreate(
            rows.map((row) => ({ ...row, google_calendar_id: calendar.id })),
            {
                updateOnDuplicate: [
                    'series_google_id',
                    'is_series',
                    'starts_at',
                    'ends_at',
                    'etag',
                    'data',
                    'updated_at',
                ],
                conflictAttributes: ['google_calendar_id', 'google_id'],
                ...options,
            }
        );
    }

    upsertEvent(calendar, row) {
        return this.upsertEvents(calendar, [row]);
    }

    // Applies one sync in a single step, so nobody sees half of it.
    async applySync(calendar, { rows, deletedIds, syncToken, replaceAll }) {
        await sequelize.transaction(async (transaction) => {
            if (replaceAll) await this.clearEvents(calendar, { transaction });
            if (deletedIds.length > 0) {
                await GoogleEvent.destroy({
                    where: {
                        google_calendar_id: calendar.id,
                        [Op.or]: [
                            { google_id: deletedIds },
                            { series_google_id: deletedIds },
                        ],
                    },
                    transaction,
                });
            }
            if (rows.length > 0) {
                await GoogleEvent.bulkCreate(
                    rows.map((row) => ({
                        ...row,
                        google_calendar_id: calendar.id,
                    })),
                    {
                        updateOnDuplicate: [
                            'series_google_id',
                            'is_series',
                            'starts_at',
                            'ends_at',
                            'etag',
                            'data',
                            'updated_at',
                        ],
                        conflictAttributes: ['google_calendar_id', 'google_id'],
                        transaction,
                    }
                );
            }
            await calendar.update(
                {
                    sync_token: syncToken,
                    last_synced_at: new Date(),
                    last_error: null,
                },
                { transaction }
            );
        });
    }

    // Single events that touch the window, plus every series and changed
    // occurrence, which only expanding the series can place.
    findEventsForWindow(calendarIds, from, to) {
        return GoogleEvent.findAll({
            where: {
                google_calendar_id: calendarIds,
                [Op.or]: [
                    { is_series: true },
                    { series_google_id: { [Op.ne]: null } },
                    {
                        starts_at: { [Op.lte]: to },
                        ends_at: { [Op.gte]: from },
                    },
                ],
            },
            raw: true,
        });
    }

    findEvent(calendarId, googleId) {
        return GoogleEvent.findOne({
            where: { google_calendar_id: calendarId, google_id: googleId },
        });
    }

    findFeedAddresses(userId) {
        return CalendarFeed.findAll({
            where: { user_id: userId },
            attributes: ['uid', 'url_encrypted', 'url_host'],
        });
    }

    findUser(userId) {
        return User.findByPk(userId, { attributes: ['id', 'timezone'] });
    }
}

module.exports = new GoogleCalendarRepository();
