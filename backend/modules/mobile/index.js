'use strict';

const { publicRoutes, routes } = require('./routes');
const mobileService = require('./service');

// Pairing for the Android companion app (QR code from the web app, or the
// in-app browser sign-in used for SSO accounts). See docs/32-android-app.md.
module.exports = { publicRoutes, routes, mobileService };
