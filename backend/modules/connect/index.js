'use strict';

module.exports = {
    get routes() {
        return require('./routes');
    },
    get tokenStore() {
        return require('./tokenStore');
    },
};
