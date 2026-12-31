import React, { useState, useEffect } from 'react';
import { getIntlLocale } from '../../../utils/dateUtils';
import { useTranslation } from 'react-i18next';
import {
    CpuChipIcon,
    DocumentDuplicateIcon,
} from '@heroicons/react/24/outline';
import { useToast } from '../../Shared/ToastContext';
import { getApiPath } from '../../../config/paths';
import {
    OAuthConnections,
    listOAuthConnections,
    revokeOAuthConnection,
} from '../../../utils/oauthService';

interface McpTabProps {
    isActive: boolean;
}

interface McpConfig {
    mcpServers: {
        tududi: {
            command: string;
            args: string[];
            env: {
                TUDUDI_API_TOKEN: string;
            };
        };
    };
}

interface ToolCategory {
    category: string;
    count: number;
    tools: string[];
}

const McpTab: React.FC<McpTabProps> = ({ isActive }) => {
    const { t } = useTranslation();
    const { showSuccessToast, showErrorToast } = useToast();
    const [config, setConfig] = useState<string>('');
    const [loading, setLoading] = useState(false);
    const [tools, setTools] = useState<ToolCategory[]>([]);
    const [oauth, setOauth] = useState<OAuthConnections | null>(null);

    useEffect(() => {
        if (isActive) {
            loadMcpConfig();
            loadMcpTools();
            loadOAuthConnections();
        }
    }, [isActive]);

    const loadOAuthConnections = async () => {
        try {
            setOauth(await listOAuthConnections());
        } catch (error) {
            console.error('Error loading connected apps:', error);
        }
    };

    const copyServerUrl = async () => {
        if (!oauth?.server_url) return;
        try {
            await navigator.clipboard.writeText(oauth.server_url);
            showSuccessToast(
                t('profile.mcp.oauth.copied', 'Server address copied')
            );
        } catch (error) {
            console.error('Error copying to clipboard:', error);
            showErrorToast(
                t(
                    'errors.copyToClipboard',
                    "Couldn't copy to clipboard. Try again."
                )
            );
        }
    };

    const disconnect = async (uid: string) => {
        try {
            await revokeOAuthConnection(uid);
            setOauth((current) =>
                current
                    ? {
                          ...current,
                          connections: current.connections.filter(
                              (c) => c.uid !== uid
                          ),
                      }
                    : current
            );
            showSuccessToast(
                t('profile.mcp.oauth.disconnected', 'App disconnected')
            );
        } catch (error) {
            showErrorToast((error as Error).message);
        }
    };

    const formatDate = (value: string | null) =>
        value
            ? new Date(value).toLocaleDateString(getIntlLocale(), {
                  dateStyle: 'medium',
              })
            : null;

    const loadMcpConfig = async () => {
        setLoading(true);
        try {
            const response = await fetch(getApiPath('mcp/config'), {
                credentials: 'include',
            });
            if (!response.ok) {
                throw new Error('Failed to load MCP configuration');
            }
            const data: McpConfig = await response.json();
            setConfig(JSON.stringify(data, null, 2));
        } catch (error) {
            console.error('Error loading MCP config:', error);
            showErrorToast(
                t(
                    'errors.loadMCPConfiguration',
                    "Couldn't load MCP configuration. Try again."
                )
            );
        } finally {
            setLoading(false);
        }
    };

    const loadMcpTools = async () => {
        try {
            const response = await fetch(getApiPath('mcp/tools'), {
                credentials: 'include',
            });
            if (!response.ok) {
                throw new Error('Failed to load MCP tools');
            }
            const data = await response.json();
            setTools(data.tools);
        } catch (error) {
            console.error('Error loading MCP tools:', error);
        }
    };

    const copyConfig = async () => {
        try {
            await navigator.clipboard.writeText(config);
            showSuccessToast(t('profile.mcp.copied', 'Configuration copied'));
        } catch (error) {
            console.error('Error copying to clipboard:', error);
            showErrorToast(
                t(
                    'errors.copyToClipboard',
                    "Couldn't copy to clipboard. Try again."
                )
            );
        }
    };

    if (!isActive) return null;

    return (
        <div>
            <h3 className="text-xl font-semibold text-gray-900 dark:text-white mb-6 flex items-center">
                <CpuChipIcon className="w-6 h-6 mr-3 text-blue-500" />
                {t('profile.mcp.title', 'MCP Integration')}
            </h3>

            <p className="text-sm text-gray-600 dark:text-gray-300 mb-6">
                {t(
                    'profile.mcp.description',
                    'Connect an AI assistant to your tasks, projects and notes with the Model Context Protocol (MCP).'
                )}
            </p>

            <div className="space-y-8">
                {oauth?.enabled && oauth.server_url && (
                    <section className="rounded-lg bg-gray-50 dark:bg-gray-800/60 p-4">
                        <h4 className="font-semibold text-gray-900 dark:text-white mb-2">
                            {t(
                                'profile.mcp.oauth.title',
                                'Connect by Signing In'
                            )}
                        </h4>
                        <p className="text-sm text-gray-600 dark:text-gray-300 mb-3">
                            {t(
                                'profile.mcp.oauth.description',
                                'Apps that support OAuth, such as Claude (web, desktop and mobile) and ChatGPT, only need this address. Add it as a custom connector, sign in to Tasks and allow access. No API key needed.'
                            )}
                        </p>
                        <div className="flex items-center gap-2">
                            <code className="flex-1 min-w-0 truncate px-3 py-2 text-sm font-mono bg-white dark:bg-gray-900 text-gray-800 dark:text-gray-100 rounded-md">
                                {oauth.server_url}
                            </code>
                            <button
                                type="button"
                                onClick={copyServerUrl}
                                className="inline-flex items-center px-3 py-2 text-sm font-medium text-white bg-blue-600 rounded-md hover:bg-blue-700"
                            >
                                <DocumentDuplicateIcon className="w-4 h-4 mr-1" />
                                {t(
                                    'profile.mcp.step2.copy',
                                    'Copy Configuration'
                                )}
                            </button>
                        </div>

                        <h5 className="text-sm font-semibold text-gray-900 dark:text-white mt-5 mb-2">
                            {t(
                                'profile.mcp.oauth.connectedTitle',
                                'Connected Apps'
                            )}
                        </h5>
                        {oauth.connections.length === 0 ? (
                            <p className="text-sm text-gray-500 dark:text-gray-400">
                                {t(
                                    'profile.mcp.oauth.none',
                                    'No apps connected.'
                                )}
                            </p>
                        ) : (
                            <ul className="space-y-2">
                                {oauth.connections.map((connection) => (
                                    <li
                                        key={connection.uid}
                                        className="flex items-center justify-between gap-3 px-3 py-2 bg-white dark:bg-gray-900 rounded-md"
                                    >
                                        <div className="min-w-0">
                                            <p className="text-sm font-medium text-gray-900 dark:text-white truncate">
                                                {connection.client_name ||
                                                    connection.redirect_host ||
                                                    t(
                                                        'profile.mcp.oauth.unnamed',
                                                        'Unnamed app'
                                                    )}
                                            </p>
                                            <p className="text-xs text-gray-500 dark:text-gray-400 truncate">
                                                {[
                                                    connection.redirect_host,
                                                    t(
                                                        'profile.mcp.oauth.connectedOn',
                                                        'Connected {{date}}',
                                                        {
                                                            date: formatDate(
                                                                connection.created_at
                                                            ),
                                                        }
                                                    ),
                                                    connection.last_used_at
                                                        ? t(
                                                              'profile.mcp.oauth.lastUsed',
                                                              'last used {{date}}',
                                                              {
                                                                  date: formatDate(
                                                                      connection.last_used_at
                                                                  ),
                                                              }
                                                          )
                                                        : null,
                                                ]
                                                    .filter(Boolean)
                                                    .join(' · ')}
                                            </p>
                                        </div>
                                        <button
                                            type="button"
                                            onClick={() =>
                                                disconnect(connection.uid)
                                            }
                                            className="shrink-0 text-sm text-red-600 dark:text-red-400 hover:text-red-700"
                                        >
                                            {t(
                                                'profile.mcp.oauth.disconnect',
                                                'Disconnect App'
                                            )}
                                        </button>
                                    </li>
                                ))}
                            </ul>
                        )}

                        <p className="text-xs text-gray-500 dark:text-gray-400 mt-4">
                            {t(
                                'profile.mcp.oauth.apiKeyNote',
                                'For apps without OAuth, use an API key as described below.'
                            )}
                        </p>
                    </section>
                )}

                {/* Step 1: API Token */}
                <section className="">
                    <h4 className="font-semibold text-gray-900 dark:text-white mb-2">
                        {t('profile.mcp.step1.title', '1. Generate API Token')}
                    </h4>
                    <p className="text-sm text-gray-600 dark:text-gray-300 mb-3">
                        {t(
                            'profile.mcp.step1.description',
                            'The MCP server needs an API key. Create one in the API Keys tab.'
                        )}
                    </p>
                    <a
                        href="/profile?section=api-keys"
                        className="inline-flex items-center px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-md hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500"
                    >
                        {t('profile.mcp.step1.button', 'Open API Keys')}
                    </a>
                </section>

                {/* Step 2: Configuration */}
                <section className="">
                    <h4 className="font-semibold text-gray-900 dark:text-white mb-2">
                        {t(
                            'profile.mcp.step2.title',
                            '2. Configure Your MCP Client'
                        )}
                    </h4>
                    <p className="text-sm text-gray-600 dark:text-gray-300 mb-3">
                        {t(
                            'profile.mcp.step2.description',
                            'Add this configuration to your MCP client. Replace YOUR_API_TOKEN_HERE with the token you generated in step 1. This uses mcp-remote to connect to your Tasks server via HTTP. Example shown for Claude Desktop:'
                        )}
                    </p>

                    <div className="relative bg-gray-900 rounded-lg overflow-hidden">
                        <div className="flex items-center justify-between px-4 py-2 bg-gray-800 border-b border-gray-700">
                            <span className="text-xs font-mono text-gray-400">
                                claude_desktop_config.json
                            </span>
                            <button
                                onClick={copyConfig}
                                disabled={loading}
                                className="inline-flex items-center px-3 py-1 text-xs font-medium text-white bg-blue-600 rounded hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 disabled:opacity-50"
                            >
                                <DocumentDuplicateIcon className="w-4 h-4 mr-1" />
                                {t(
                                    'profile.mcp.step2.copy',
                                    'Copy Configuration'
                                )}
                            </button>
                        </div>
                        <pre className="p-4 text-sm text-gray-100 font-mono overflow-x-auto">
                            {loading
                                ? t('profile.mcp.step2.loading', 'Loading…')
                                : config}
                        </pre>
                    </div>

                    <div className="mt-3 p-3 bg-gray-50 dark:bg-gray-800 rounded-md">
                        <p className="text-xs font-medium text-gray-900 dark:text-white mb-2">
                            {t(
                                'profile.mcp.step2.locationTitle',
                                'Claude Desktop config file location:'
                            )}
                        </p>
                        <ul className="text-xs text-gray-600 dark:text-gray-300 space-y-1 font-mono">
                            <li>
                                <strong>Mac:</strong> ~/Library/Application
                                Support/Claude/claude_desktop_config.json
                            </li>
                            <li>
                                <strong>Linux:</strong>{' '}
                                ~/.config/claude/claude_desktop_config.json
                            </li>
                        </ul>
                        <p className="text-xs text-gray-600 dark:text-gray-300 mt-2">
                            {t(
                                'profile.mcp.step2.otherClients',
                                "Other MCP clients are set up differently. Check your client's documentation."
                            )}
                        </p>
                    </div>

                    <div className="mt-3 p-3 bg-gray-50 dark:bg-gray-800 rounded-md">
                        <p className="text-xs font-medium text-gray-900 dark:text-white mb-2">
                            {t(
                                'profile.mcp.remote.title',
                                'Remote Access Is On'
                            )}
                        </p>
                        <p className="text-xs text-gray-600 dark:text-gray-300">
                            {t(
                                'profile.mcp.remote.usesPrefix',
                                'This configuration uses'
                            )}{' '}
                            <code className="px-1 py-0.5 bg-gray-200 dark:bg-gray-700 rounded">
                                mcp-remote
                            </code>{' '}
                            {t(
                                'profile.mcp.remote.usesSuffix',
                                'to connect via HTTP. This means you can:'
                            )}
                        </p>
                        <ul className="text-xs text-gray-600 dark:text-gray-300 mt-2 ml-4 list-disc space-y-1">
                            <li>
                                {t(
                                    'profile.mcp.remote.local',
                                    'Access local Tasks (localhost)'
                                )}
                            </li>
                            <li>
                                {t(
                                    'profile.mcp.remote.cloud',
                                    'Access remote Tasks (cloud servers)'
                                )}
                            </li>
                            <li>
                                {t(
                                    'profile.mcp.remote.docker',
                                    'Use from Docker deployments'
                                )}
                            </li>
                            <li>
                                {t(
                                    'profile.mcp.remote.tokens',
                                    'Connect securely with API tokens'
                                )}
                            </li>
                        </ul>
                    </div>
                </section>

                {/* Step 3: Available Tools */}
                <section className="">
                    <h4 className="font-semibold text-gray-900 dark:text-white mb-2">
                        {t(
                            'profile.mcp.step3.title',
                            '3. Available Operations'
                        )}
                    </h4>
                    <p className="text-sm text-gray-600 dark:text-gray-300 mb-4">
                        {t(
                            'profile.mcp.step3.description',
                            'Your MCP client can use these tools:'
                        )}
                    </p>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {tools.map((category) => (
                            <div
                                key={category.category}
                                className="p-4 bg-gray-50 dark:bg-gray-800 rounded-lg"
                            >
                                <h5 className="text-sm font-semibold text-gray-900 dark:text-white mb-2">
                                    {category.category} ({category.count})
                                </h5>
                                <ul className="text-sm text-gray-600 dark:text-gray-300 space-y-1">
                                    {category.tools.map((tool) => (
                                        <li
                                            key={tool}
                                            className="font-mono text-xs"
                                        >
                                            {tool}
                                        </li>
                                    ))}
                                </ul>
                            </div>
                        ))}
                    </div>
                </section>

                {/* Step 4: Usage */}
                <section className="">
                    <h4 className="font-semibold text-gray-900 dark:text-white mb-2">
                        {t('profile.mcp.step4.title', '4. Start Using')}
                    </h4>
                    <p className="text-sm text-gray-600 dark:text-gray-300 mb-3">
                        {t(
                            'profile.mcp.step4.description',
                            'Restart your MCP client after adding the configuration. Then ask it, for example:'
                        )}
                    </p>
                    <div className="p-4 bg-gray-50 dark:bg-gray-800 rounded-lg">
                        <p className="text-xs font-medium text-gray-700 dark:text-gray-300 mb-2">
                            {t(
                                'profile.mcp.step4.examplesTitle',
                                'Example prompts:'
                            )}
                        </p>
                        <ul className="text-sm text-gray-600 dark:text-gray-300 space-y-2">
                            <li>
                                &quot;
                                {t(
                                    'profile.mcp.example1',
                                    'Show me my tasks for today'
                                )}
                                &quot;
                            </li>
                            <li>
                                &quot;
                                {t(
                                    'profile.mcp.example2',
                                    'Create a task to review the MCP integration'
                                )}
                                &quot;
                            </li>
                            <li>
                                &quot;
                                {t(
                                    'profile.mcp.example3',
                                    'What projects do I have in progress?'
                                )}
                                &quot;
                            </li>
                            <li>
                                &quot;
                                {t(
                                    'profile.mcp.example4',
                                    'Add a reminder to my inbox to check emails'
                                )}
                                &quot;
                            </li>
                            <li>
                                &quot;
                                {t(
                                    'profile.mcp.example5',
                                    'Search for tasks related to documentation'
                                )}
                                &quot;
                            </li>
                        </ul>
                    </div>

                    <div className="mt-3 p-3 bg-gray-50 dark:bg-gray-800 rounded-md">
                        <p className="text-xs font-medium text-gray-900 dark:text-white mb-1">
                            {t(
                                'profile.mcp.troubleshooting.title',
                                'Troubleshooting'
                            )}
                        </p>
                        <p className="text-xs text-gray-600 dark:text-gray-300">
                            {t(
                                'profile.mcp.troubleshooting.intro',
                                "If your MCP client can't connect, check that:"
                            )}
                        </p>
                        <ul className="text-xs text-gray-600 dark:text-gray-300 mt-2 ml-4 list-disc space-y-1">
                            <li>
                                {t(
                                    'profile.mcp.troubleshooting.token',
                                    'Your API token is valid and not expired'
                                )}
                            </li>
                            <li>
                                {t(
                                    'profile.mcp.troubleshooting.server',
                                    'The Tasks server is running and accessible'
                                )}
                            </li>
                            <li>
                                {t(
                                    'profile.mcp.troubleshooting.restart',
                                    "You've restarted your MCP client completely"
                                )}
                            </li>
                            <li>
                                {t(
                                    'profile.mcp.troubleshooting.firewall',
                                    'For remote servers, check your firewall settings'
                                )}
                            </li>
                        </ul>
                    </div>
                </section>
            </div>
        </div>
    );
};

export default McpTab;
