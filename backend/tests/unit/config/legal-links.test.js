const legalWith = (env) => {
    const saved = { ...process.env };
    Object.assign(process.env, env);
    jest.resetModules();
    const { getConfig } = require('../../../config/config');
    const { legal } = getConfig();
    process.env = saved;
    return legal;
};

describe('legal links config', () => {
    it('passes web addresses through', () => {
        expect(
            legalWith({
                TUDUDI_PRIVACY_URL: 'https://example.com/privacy',
                TUDUDI_TERMS_URL: ' https://example.com/terms ',
            })
        ).toMatchObject({
            privacyUrl: 'https://example.com/privacy',
            termsUrl: 'https://example.com/terms',
        });
    });

    it('drops anything that is not http or https', () => {
        expect(
            legalWith({
                TUDUDI_PRIVACY_URL: 'javascript:alert(1)',
                TUDUDI_TERMS_URL: 'example.com/terms',
            })
        ).toMatchObject({ privacyUrl: null, termsUrl: null });
    });
});
