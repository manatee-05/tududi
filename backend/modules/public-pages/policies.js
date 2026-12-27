'use strict';

// The operator's own privacy policy and terms, written in Markdown and named
// by TUDUDI_PRIVACY_FILE and TUDUDI_TERMS_FILE. The files are read when they
// are asked for, so an edit shows without a restart.

const fs = require('fs');
const { getConfig } = require('../../config/config');
const { renderMarkdown } = require('../blog/render');
const { logError } = require('../../services/logService');

const POLICIES = {
    privacy: { title: 'Privacy Policy', file: 'privacyFile' },
    terms: { title: 'Terms of Service', file: 'termsFile' },
};

// A gap left to fill in, such as [LEGAL NAME]. A link's text is not one.
const PLACEHOLDER = /\[[A-Z][A-Z0-9 ]+\](?![([])/;

const cache = new Map();

function load(name, file) {
    const { title } = POLICIES[name];
    try {
        const text = fs.readFileSync(file, 'utf8').trim();
        const gap = text.match(PLACEHOLDER);
        if (!text) throw new Error('the file is empty');
        if (gap) throw new Error(`${gap[0]} still has to be filled in`);
        return { title, html: renderMarkdown(text, () => null) };
    } catch (error) {
        logError(`${title} is not shown (${file}): ${error.message}`);
        return null;
    }
}

// { title, html }, or null when there is no file or it can't be published.
function getPolicy(name) {
    const file = getConfig().legal[POLICIES[name].file];
    if (!file) return null;

    const stat = fs.statSync(file, { throwIfNoEntry: false });
    const version = stat ? `${file}:${stat.mtimeMs}:${stat.size}` : file;
    const cached = cache.get(name);
    if (cached?.version === version) return cached.policy;

    const policy = load(name, file);
    cache.set(name, { version, policy });
    return policy;
}

// The address to link: the one the operator set, else the page served here.
function policyUrl(name, pageUrl) {
    const { legal } = getConfig();
    const set = name === 'privacy' ? legal.privacyUrl : legal.termsUrl;
    return set || (getPolicy(name) ? pageUrl : null);
}

module.exports = { getPolicy, policyUrl };
