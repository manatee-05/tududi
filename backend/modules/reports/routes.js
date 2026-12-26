'use strict';

const express = require('express');
const router = express.Router();
const { requireAuth } = require('../../middleware/auth');
const { getAuthenticatedUserId } = require('../../utils/request-utils');
const { getGtdReport } = require('./service');
const { getWeeklyReview, finishWeeklyReview } = require('./weeklyReview');
const { logError } = require('../../services/logService');

router.get('/reports/gtd', requireAuth, async (req, res) => {
    try {
        const userId = getAuthenticatedUserId(req);
        if (!userId) return res.status(401).json({ error: 'Unauthorized' });

        const timezone = req.currentUser?.timezone || 'UTC';
        const report = await getGtdReport(userId, timezone);
        res.json(report);
    } catch (err) {
        logError('Error generating GTD report:', err);
        res.status(500).json({ error: 'Failed to generate report' });
    }
});

router.get('/reports/weekly-review', requireAuth, async (req, res, next) => {
    try {
        res.json(await getWeeklyReview(req.currentUser));
    } catch (err) {
        next(err);
    }
});

router.post(
    '/reports/weekly-review/finish',
    requireAuth,
    async (req, res, next) => {
        try {
            res.json(await finishWeeklyReview(req.currentUser.id));
        } catch (err) {
            next(err);
        }
    }
);

module.exports = router;
