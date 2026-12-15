'use strict';

const express = require('express');
const service = require('./service');
const { getAuthenticatedUserId } = require('../../utils/request-utils');
const { requireRecentAuth } = require('../mfa/session');
const { blockDemoUser } = require('../../middleware/demo');
const {
    apiKeyManagementLimiter,
    signInLinkLimiter,
} = require('../../middleware/rateLimiter');

// Before requireAuth: the phone has no credentials yet, only the code.
const publicRoutes = express.Router();

/**
 * POST /api/mobile/pairings/redeem
 * Body: { code, code_verifier?, device_name? }
 * Trades a pairing code for a new API key for the Android app.
 */
publicRoutes.post(
    '/mobile/pairings/redeem',
    signInLinkLimiter,
    async (req, res, next) => {
        try {
            const { code, code_verifier, device_name } = req.body || {};
            const result = await service.redeemPairing({
                code,
                codeVerifier: code_verifier,
                deviceName: device_name,
            });
            res.status(201).json(result);
        } catch (error) {
            next(error);
        }
    }
);

const routes = express.Router();

/**
 * POST /api/mobile/pairings
 * Body: { code_challenge?, server_url? }
 * Makes a one-time pairing code for the signed-in user. Like a new API key,
 * it asks for the password or 2FA code again when the sign-in is not recent.
 * With server_url, the answer also carries the tududi://pair link and its QR
 * code for the Profile page.
 */
routes.post(
    '/mobile/pairings',
    apiKeyManagementLimiter,
    blockDemoUser,
    requireRecentAuth,
    async (req, res, next) => {
        try {
            const userId = getAuthenticatedUserId(req);
            const { code, expiresAt } = service.createPairing(userId, {
                codeChallenge: req.body?.code_challenge,
            });
            const body = { code, expires_at: expiresAt.toISOString() };
            const serverUrl = service.cleanServerUrl(req.body?.server_url);
            if (serverUrl) {
                body.server_url = serverUrl;
                body.pair_url = service.pairLink(serverUrl, code);
                body.qr_svg = await service.pairQrSvg(body.pair_url);
            }
            res.status(201).json(body);
        } catch (error) {
            next(error);
        }
    }
);

module.exports = { publicRoutes, routes };
