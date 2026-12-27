'use strict';

// Pages anyone can read without signing in: what the app is, at the main
// address, and the operator's policies. The server writes the whole page, so
// they also work without scripts. Google asks for them before it reviews an
// app that links Google accounts (docs/33-google-calendar.md).

const path = require('path');
const ejs = require('ejs');
const express = require('express');
const googleClient = require('../google-calendar/client');
const { getPolicy, policyUrl } = require('./policies');

const view = (name) => path.join(__dirname, 'views', name);

async function render(req, res, next, template, data) {
    // Relative addresses keep working when the app is served under a
    // sub-path, which the server doesn't see.
    const root = req.path.length > 1 && req.path.endsWith('/') ? '../' : './';
    try {
        const html = await ejs.renderFile(view(template), {
            root,
            privacyUrl: policyUrl('privacy', `${root}privacy`),
            termsUrl: policyUrl('terms', `${root}terms`),
            ...data,
        });
        // The main address answers differently once someone is signed in.
        res.set('Cache-Control', 'no-store').type('html').send(html);
    } catch (error) {
        next(error);
    }
}

const router = express.Router();

router.get('/', (req, res, next) => {
    if (req.session?.userId) return next();
    return render(req, res, next, 'home.ejs', {
        google: googleClient.isConfigured(),
    });
});

['privacy', 'terms'].forEach((name) => {
    router.get(`/${name}`, (req, res, next) => {
        const policy = getPolicy(name);
        if (!policy) return next();
        return render(req, res, next, 'policy.ejs', { policy });
    });
});

module.exports = { routes: router, policyUrl };
