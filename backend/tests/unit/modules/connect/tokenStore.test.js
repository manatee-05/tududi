jest.mock('../../../../modules/oidc/service', () => ({
    refreshAccessToken: jest.fn(),
}));

const { refreshAccessToken } = require('../../../../modules/oidc/service');
const { tokenStore } = require('../../../../modules/connect');
const {
    unlinkIdentity,
} = require('../../../../modules/oidc/oidcIdentityService');
const { ConnectToken, OIDCIdentity } = require('../../../../models');
const { decrypt } = require('../../../../shared/crypto/secretCipher');
const { createTestUser } = require('../../../helpers/testUtils');

const PRINT = 'printscrip:print';

// Calling other projects: what sign-in asks for, how the refresh token is
// kept, and what happens when consent is gone.
describe('Connect: tokens for other projects', () => {
    let user;

    beforeEach(async () => {
        jest.replaceProperty(process, 'env', {
            ...process.env,
            TUDUDI_ENCRYPTION_KEY: 'a-test-key',
            TUDUDI_CONNECT_REQUEST_SCOPES: PRINT,
        });
        user = await createTestUser({ email: 'print@example.com' });
    });

    const signIn = (overrides = {}) =>
        tokenStore.saveFromSignIn(user.id, 'manatee-id', {
            refreshToken: 'refresh-1',
            scope: `openid ${PRINT} offline_access`,
            ...overrides,
        });
    const stored = () => ConnectToken.findOne({ where: { user_id: user.id } });

    it('leaves the sign-in scope alone unless scopes are configured', () => {
        expect(tokenStore.signInScope('manatee-id', 'openid email')).toBe(
            `openid email ${PRINT} offline_access`
        );
        expect(tokenStore.signInScope('google', 'openid email')).toBe(
            'openid email'
        );
        process.env.TUDUDI_CONNECT_REQUEST_SCOPES = '';
        expect(tokenStore.signInScope('manatee-id', 'openid email')).toBe(
            'openid email'
        );
    });

    it('keeps the refresh token encrypted, one per user', async () => {
        await signIn();
        await signIn({ refreshToken: 'refresh-2' });

        expect(await ConnectToken.count()).toBe(1);
        const row = await stored();
        expect(row.refresh_token).not.toContain('refresh-2');
        expect(decrypt(row.refresh_token)).toBe('refresh-2');
        expect(row.scopes).toEqual([PRINT]);
    });

    it('drops the token when a sign-in no longer grants the scope', async () => {
        await signIn();
        await signIn({ scope: 'openid' });
        expect(await stored()).toBeNull();
    });

    it('does not fail the sign-in when the token cannot be kept', async () => {
        for (const key of [
            'TUDUDI_ENCRYPTION_KEY',
            'TUDUDI_OIDC_SECRET_ENCRYPTION_KEY',
            'TUDUDI_SESSION_SECRET',
        ]) {
            delete process.env[key];
        }
        jest.spyOn(console, 'error').mockImplementation(() => {});
        await expect(signIn()).resolves.toBeUndefined();
        expect(await stored()).toBeNull();
    });

    it('gives an access token and keeps the rotated refresh token', async () => {
        await signIn();
        refreshAccessToken.mockResolvedValue({
            accessToken: 'access',
            refreshToken: 'refresh-2',
        });

        expect(await tokenStore.getAccessToken(user.id, PRINT)).toBe('access');
        expect(refreshAccessToken).toHaveBeenCalledWith(
            'manatee-id',
            'refresh-1'
        );
        expect(decrypt((await stored()).refresh_token)).toBe('refresh-2');
    });

    it('uses each rotated token once when two calls come together', async () => {
        await signIn();
        let n = 1;
        refreshAccessToken.mockImplementation(async () => ({
            accessToken: 'access',
            refreshToken: `refresh-${++n}`,
        }));

        await Promise.all([
            tokenStore.getAccessToken(user.id, PRINT),
            tokenStore.getAccessToken(user.id, PRINT),
        ]);
        expect(refreshAccessToken.mock.calls.map((c) => c[1])).toEqual([
            'refresh-1',
            'refresh-2',
        ]);
    });

    it('forgets the token and asks for consent once it is revoked', async () => {
        await signIn();
        refreshAccessToken.mockRejectedValue(
            Object.assign(new Error('revoked'), { error: 'invalid_grant' })
        );

        await expect(
            tokenStore.getAccessToken(user.id, PRINT)
        ).rejects.toMatchObject({ code: 'consent_required', scope: PRINT });
        expect(await stored()).toBeNull();
    });

    it('asks for consent when only this scope was taken back', async () => {
        await signIn();
        refreshAccessToken.mockResolvedValue({
            accessToken: 'access',
            scope: 'openid offline_access',
        });
        await expect(
            tokenStore.getAccessToken(user.id, PRINT)
        ).rejects.toMatchObject({ code: 'consent_required' });
    });

    it('keeps the token when Manatee ID is only unreachable', async () => {
        await signIn();
        refreshAccessToken.mockRejectedValue(new Error('timeout'));
        await expect(tokenStore.getAccessToken(user.id, PRINT)).rejects.toThrow(
            'timeout'
        );
        expect(await stored()).not.toBeNull();
    });

    it('does nothing for a suspended user or one who never agreed', async () => {
        await expect(
            tokenStore.getAccessToken(user.id, PRINT)
        ).rejects.toMatchObject({ code: 'consent_required' });

        await signIn();
        await user.update({ suspended_at: new Date() });
        await expect(
            tokenStore.getAccessToken(user.id, PRINT)
        ).rejects.toMatchObject({ code: 'consent_required' });
        expect(refreshAccessToken).not.toHaveBeenCalled();
    });

    it('goes away with the Manatee ID link', async () => {
        await signIn();
        const identity = await OIDCIdentity.create({
            user_id: user.id,
            provider_slug: 'manatee-id',
            subject: 'subject',
        });
        await unlinkIdentity(identity.id, user.id);
        expect(await stored()).toBeNull();
    });
});
