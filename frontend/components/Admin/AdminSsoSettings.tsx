import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
    AdminOidcConfig,
    AdminOidcProvider,
    fetchAdminOidcConfig,
    saveAdminOidcConfig,
    testOidcIssuer,
} from '../../utils/adminOidcConfigService';
import { useToast } from '../Shared/ToastContext';
import {
    AdminEmpty,
    AdminError,
    AdminRow,
    AdminSection,
    AdminSkeleton,
    AdminSwitch,
    BUTTON,
    INPUT,
    MUTED,
} from './ui';

interface Draft {
    // Tells drafts apart while their slugs are being typed.
    key: number;
    slug: string;
    name: string;
    issuer: string;
    clientId: string;
    clientSecret: string;
    scope: string;
    autoProvision: boolean;
    requireVerifiedEmail: boolean;
    adminDomains: string;
    secretSet: boolean;
    secretLast4: string | null;
}

let nextKey = 0;

const toDraft = (provider?: AdminOidcProvider): Draft => ({
    key: nextKey++,
    slug: provider?.slug ?? '',
    name: provider?.name ?? '',
    issuer: provider?.issuer ?? '',
    clientId: provider?.clientId ?? '',
    clientSecret: '',
    scope: provider?.scope || 'openid profile email',
    autoProvision: provider?.autoProvision ?? true,
    requireVerifiedEmail: provider?.requireVerifiedEmail === true,
    adminDomains: (provider?.adminEmailDomains ?? []).join(', '),
    secretSet: provider?.client_secret_set ?? false,
    secretLast4: provider?.client_secret_last4 ?? null,
});

const slugFrom = (name: string) =>
    name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '');

const Field: React.FC<{
    label: string;
    hint?: string;
    required?: boolean;
    wide?: boolean;
    children: (id: string) => React.ReactNode;
}> = ({ label, hint, required, wide, children }) => {
    const id = React.useId();
    return (
        <div className={wide ? 'sm:col-span-2' : ''}>
            <label
                htmlFor={id}
                className="mb-1 block text-sm text-gray-900 dark:text-gray-100"
            >
                {label}
                {required && ' *'}
            </label>
            {children(id)}
            {hint && <p className={`mt-1 text-sm ${MUTED}`}>{hint}</p>}
        </div>
    );
};

const ProviderForm: React.FC<{
    draft: Draft;
    callbackBase: string;
    onChange: (patch: Partial<Draft>) => void;
    onRemove: () => void;
}> = ({ draft, callbackBase, onChange, onRemove }) => {
    const { t } = useTranslation();
    const { showSuccessToast, showErrorToast } = useToast();
    const [testing, setTesting] = useState(false);
    const [test, setTest] = useState<{ ok: boolean; text: string } | null>(
        null
    );
    const callback = `${callbackBase}${draft.slug || slugFrom(draft.name)}`;

    const copy = async () => {
        try {
            await navigator.clipboard.writeText(callback);
            showSuccessToast(t('adminArea.sso.copied', 'Callback URL copied'));
        } catch {
            showErrorToast(
                t(
                    'adminArea.sso.copyFailed',
                    'The browser did not allow copying. Select the text instead.'
                )
            );
        }
    };

    const runTest = async () => {
        setTesting(true);
        setTest(null);
        try {
            const result = await testOidcIssuer(draft.issuer);
            setTest(
                result.ok
                    ? {
                          ok: true,
                          text: t(
                              'adminArea.sso.testOk',
                              'The provider answered. The client ID and secret are checked at the first sign-in.'
                          ),
                      }
                    : {
                          ok: false,
                          text:
                              result.reason === 'incomplete'
                                  ? t(
                                        'adminArea.sso.testIncomplete',
                                        'Something answered at this address, but it is not an OpenID Connect provider.'
                                    )
                                  : t(
                                        'adminArea.sso.testUnreachable',
                                        'No provider was found at this address. Check the issuer URL and that this server can reach it.'
                                    ),
                      }
            );
        } catch (err: any) {
            setTest({ ok: false, text: err.message });
        } finally {
            setTesting(false);
        }
    };

    const text = (
        field:
            'name' | 'slug' | 'issuer' | 'clientId' | 'scope' | 'adminDomains',
        required = false
    ) =>
        function TextInput(id: string) {
            return (
                <input
                    id={id}
                    type="text"
                    value={draft[field]}
                    aria-required={required}
                    onChange={(e) => {
                        if (field === 'issuer') setTest(null);
                        onChange({ [field]: e.target.value });
                    }}
                    className={INPUT}
                    data-testid={`sso-${field}`}
                />
            );
        };

    const checkbox = (
        field: 'autoProvision' | 'requireVerifiedEmail',
        label: string,
        hint: string
    ) => (
        <label className="flex items-start gap-2 text-sm">
            <input
                type="checkbox"
                checked={draft[field]}
                onChange={(e) => onChange({ [field]: e.target.checked })}
                className="mt-0.5 h-4 w-4"
                data-testid={`sso-${field}`}
            />
            <span>
                <span className="text-gray-900 dark:text-gray-100">
                    {label}
                </span>
                <span className={`block ${MUTED}`}>{hint}</span>
            </span>
        </label>
    );

    return (
        <fieldset className="px-4 py-4" data-testid="sso-provider">
            <legend className="sr-only">
                {draft.name || t('adminArea.sso.newProvider', 'New Provider')}
            </legend>
            <div className="mb-3 flex items-center justify-between gap-3">
                <h3
                    className="text-sm font-semibold text-gray-900 dark:text-gray-100"
                    aria-hidden="true"
                >
                    {draft.name ||
                        t('adminArea.sso.newProvider', 'New Provider')}
                </h3>
                <button
                    type="button"
                    onClick={onRemove}
                    className={BUTTON.quietDanger}
                >
                    {t('adminArea.sso.remove', 'Remove Provider')}
                </button>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
                <Field
                    label={t('adminArea.sso.name', 'Name')}
                    hint={t(
                        'adminArea.sso.nameHint',
                        'Shown on the sign-in button.'
                    )}
                    required
                >
                    {text('name', true)}
                </Field>
                <Field
                    label={t('adminArea.sso.slug', 'Short name')}
                    hint={t(
                        'adminArea.sso.slugHint',
                        'Ends the callback URL. Leave it alone once people sign in with it.'
                    )}
                >
                    {(id) => (
                        <input
                            id={id}
                            type="text"
                            value={draft.slug}
                            placeholder={slugFrom(draft.name)}
                            onChange={(e) => onChange({ slug: e.target.value })}
                            className={INPUT}
                            data-testid="sso-slug"
                        />
                    )}
                </Field>
                <Field
                    label={t('adminArea.sso.issuer', 'Issuer URL')}
                    required
                    wide
                >
                    {(id) => (
                        <div className="flex flex-wrap gap-2">
                            <div className="min-w-0 flex-1 basis-56">
                                {text('issuer', true)(id)}
                            </div>
                            <button
                                type="button"
                                className={BUTTON.secondary}
                                onClick={runTest}
                                disabled={testing || !draft.issuer.trim()}
                                data-testid="sso-test"
                            >
                                {t('adminArea.sso.test', 'Test Connection')}
                            </button>
                        </div>
                    )}
                </Field>
                {test && (
                    <p
                        role="status"
                        className={`text-sm sm:col-span-2 ${
                            test.ok
                                ? 'text-gray-900 dark:text-gray-100'
                                : 'text-red-700 dark:text-red-400'
                        }`}
                        data-testid="sso-test-result"
                    >
                        {test.text}
                    </p>
                )}
                <Field
                    label={t('adminArea.sso.clientId', 'Client ID')}
                    required
                >
                    {text('clientId', true)}
                </Field>
                <Field
                    label={t('adminArea.sso.secret', 'Client secret')}
                    required={!draft.secretSet}
                    hint={
                        draft.secretSet
                            ? t(
                                  'adminArea.sso.secretSet',
                                  'Saved, ending in {{last4}}. Leave blank to keep it.',
                                  { last4: draft.secretLast4 ?? '' }
                              )
                            : undefined
                    }
                >
                    {(id) => (
                        <input
                            id={id}
                            type="password"
                            autoComplete="new-password"
                            value={draft.clientSecret}
                            aria-required={!draft.secretSet}
                            onChange={(e) =>
                                onChange({ clientSecret: e.target.value })
                            }
                            className={INPUT}
                            data-testid="sso-secret"
                        />
                    )}
                </Field>
                <Field label={t('adminArea.sso.scope', 'Scopes')}>
                    {text('scope')}
                </Field>
                <Field
                    label={t('adminArea.sso.domains', 'Admin email domains')}
                    hint={t(
                        'adminArea.sso.domainsHint',
                        'New accounts with these addresses become admins. Separate with commas.'
                    )}
                >
                    {text('adminDomains')}
                </Field>
                <Field
                    label={t('adminArea.sso.callback', 'Callback URL')}
                    hint={t(
                        'adminArea.sso.callbackHint',
                        'Add this redirect address at the provider.'
                    )}
                    wide
                >
                    {(id) => (
                        <div className="flex flex-wrap gap-2">
                            <input
                                id={id}
                                type="text"
                                readOnly
                                value={callback}
                                className={`${INPUT} min-w-0 flex-1 basis-56`}
                                data-testid="sso-callback"
                            />
                            <button
                                type="button"
                                className={BUTTON.secondary}
                                onClick={copy}
                            >
                                {t('adminArea.sso.copy', 'Copy URL')}
                            </button>
                        </div>
                    )}
                </Field>
            </div>
            <div className="mt-4 space-y-3">
                {checkbox(
                    'autoProvision',
                    t(
                        'adminArea.sso.provision',
                        'Create an account at the first sign-in'
                    ),
                    t(
                        'adminArea.sso.provisionHint',
                        'When off, only people who already have an account can sign in.'
                    )
                )}
                {checkbox(
                    'requireVerifiedEmail',
                    t(
                        'adminArea.sso.verified',
                        'Accept verified email addresses only'
                    ),
                    t(
                        'adminArea.sso.verifiedHint',
                        'When off, make sure people cannot change their own address at the provider: a sign-in is matched to an account by email.'
                    )
                )}
            </div>
        </fieldset>
    );
};

// Single sign-on providers. What is saved here lives in the database and
// replaces the OIDC_* environment variables.
const AdminSsoSettings: React.FC = () => {
    const { t } = useTranslation();
    const { showSuccessToast } = useToast();
    const [config, setConfig] = useState<AdminOidcConfig | null>(null);
    const [enabled, setEnabled] = useState(false);
    const [drafts, setDrafts] = useState<Draft[]>([]);
    const [changed, setChanged] = useState(false);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const show = useCallback((next: AdminOidcConfig) => {
        setConfig(next);
        setEnabled(next.enabled);
        setDrafts(next.providers.map((provider) => toDraft(provider)));
        setChanged(false);
    }, []);

    const load = useCallback(async () => {
        setError(null);
        try {
            show(await fetchAdminOidcConfig());
        } catch (err: any) {
            setError(err.message);
        }
    }, [show]);

    useEffect(() => {
        load();
    }, [load]);

    const change = (key: number, patch: Partial<Draft>) => {
        setChanged(true);
        setDrafts((prev) =>
            prev.map((d) => (d.key === key ? { ...d, ...patch } : d))
        );
    };

    const save = async (e: React.FormEvent) => {
        e.preventDefault();
        setError(null);
        const incomplete = drafts.find(
            (d) =>
                !d.name.trim() ||
                !d.issuer.trim() ||
                !d.clientId.trim() ||
                (!d.secretSet && !d.clientSecret)
        );
        if (incomplete) {
            setError(
                t(
                    'adminArea.sso.incomplete',
                    '{{name}} needs a name, an issuer URL, a client ID and a client secret.',
                    {
                        name:
                            incomplete.name.trim() ||
                            t('adminArea.sso.newProvider', 'New Provider'),
                    }
                )
            );
            return;
        }
        setSaving(true);
        try {
            show(
                await saveAdminOidcConfig({
                    enabled,
                    providers: drafts.map((d) => ({
                        slug: d.slug.trim() || slugFrom(d.name),
                        name: d.name.trim(),
                        issuer: d.issuer.trim(),
                        clientId: d.clientId.trim(),
                        clientSecret: d.clientSecret || undefined,
                        scope: d.scope.trim() || undefined,
                        autoProvision: d.autoProvision,
                        requireVerifiedEmail: d.requireVerifiedEmail,
                        adminEmailDomains: d.adminDomains
                            .split(',')
                            .map((domain) => domain.trim())
                            .filter(Boolean),
                    })),
                })
            );
            showSuccessToast(
                t('adminArea.sso.saved', 'Single sign-on settings saved')
            );
        } catch (err: any) {
            setError(err.message);
        } finally {
            setSaving(false);
        }
    };

    if (!config) {
        return error ? (
            <AdminError message={error} onRetry={load} />
        ) : (
            <AdminSkeleton rows={3} />
        );
    }

    return (
        <form onSubmit={save} noValidate data-testid="sso-settings">
            <AdminSection
                title={t('adminArea.sso.title', 'Single Sign-On')}
                description={
                    config.source === 'env' && config.providers.length > 0
                        ? t(
                              'adminArea.sso.fromEnv',
                              'These values come from the OIDC environment variables. Saving here replaces them.'
                          )
                        : t(
                              'adminArea.sso.description',
                              'Lets people sign in with an OpenID Connect provider such as Authentik, Keycloak or Google.'
                          )
                }
            >
                <AdminRow
                    label={t('adminArea.sso.enabled', 'Allow single sign-on')}
                    hint={t(
                        'adminArea.sso.enabledHint',
                        'Takes effect when you save.'
                    )}
                >
                    <AdminSwitch
                        checked={enabled}
                        onChange={(value) => {
                            setEnabled(value);
                            setChanged(true);
                        }}
                        label={t(
                            'adminArea.sso.enabled',
                            'Allow single sign-on'
                        )}
                        testId="sso-enabled"
                    />
                </AdminRow>
                {drafts.length === 0 && (
                    <AdminEmpty>
                        {t(
                            'adminArea.sso.empty',
                            'No provider is set up. Add one, then register the callback URL with it.'
                        )}
                    </AdminEmpty>
                )}
                {drafts.map((draft) => (
                    <ProviderForm
                        key={draft.key}
                        draft={draft}
                        callbackBase={config.callback_base ?? ''}
                        onChange={(patch) => change(draft.key, patch)}
                        onRemove={() => {
                            setChanged(true);
                            setDrafts((prev) =>
                                prev.filter((d) => d.key !== draft.key)
                            );
                        }}
                    />
                ))}
            </AdminSection>
            {error && (
                <div className="mt-3">
                    <AdminError message={error} />
                </div>
            )}
            <div className="mt-3 flex flex-wrap items-center gap-2">
                <button
                    type="submit"
                    className={BUTTON.primary}
                    disabled={saving || !changed}
                    data-testid="sso-save"
                >
                    {t('adminArea.sso.save', 'Save Single Sign-On')}
                </button>
                <button
                    type="button"
                    className={BUTTON.secondary}
                    onClick={() => {
                        setChanged(true);
                        setDrafts((prev) => [...prev, toDraft()]);
                    }}
                    data-testid="sso-add"
                >
                    {t('adminArea.sso.add', 'Add Provider')}
                </button>
                {changed && (
                    <span className={`text-sm ${MUTED}`} role="status">
                        {t('adminArea.unsaved', 'Changes are not saved')}
                    </span>
                )}
            </div>
        </form>
    );
};

export default AdminSsoSettings;
