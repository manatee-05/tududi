const { customAlphabet } = require('nanoid');

const UID_ALPHABET = '0123456789abcdefghijkmnpqrstuvwxyz';
const UID_LENGTH = 15;
const UID_PATTERN = /^[0-9a-km-np-z]{15}$/;

function uid() {
    const generate = customAlphabet(UID_ALPHABET, UID_LENGTH);
    return generate();
}

// True for a string uid() could have made. Clients that work offline (the
// Android app) make their own uids this way, so a retried create can be
// recognised (see POST /api/task).
function isValidUid(value) {
    return typeof value === 'string' && UID_PATTERN.test(value);
}

module.exports = { uid, isValidUid };
