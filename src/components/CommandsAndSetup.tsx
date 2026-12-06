import { useState } from 'react';
import { Check, Copy, ExternalLink, RefreshCw } from 'lucide-react';
import type { BotStatusSnapshot } from '../types.ts';

interface CommandsViewProps {
  status: BotStatusSnapshot | null;
  isLoading: boolean;
  onRefresh: () => void;
  onOpenSetup: () => void;
}

const SLASH_COMMANDS = [
  {
    name: '/create',
    description: 'Create a new sticker with custom text, character pose autocomplete, offsets, rotation, size, and ephemeral toggle.',
    options: 'text*, character*, horizontal, vertical, rotation, size, ephemeral',
    contexts: 'Guild · Bot DM · Private Channel',
  },
  {
    name: '/characters',
    description: 'Display an ephemeral character embed with an interactive dropdown menu to browse all 26 characters.',
    options: 'None (interactive select menu)',
    contexts: 'Guild · Bot DM · Private Channel',
  },
  {
    name: '/code',
    description: 'Reply ephemerally with the link to the original TheOriginalAyaka/wonderhoy-bot GitHub repository.',
    options: 'None',
    contexts: 'Guild · Bot DM · Private Channel',
  },
  {
    name: '/support',
    description: 'Reply ephemerally with the support server invite link.',
    options: 'None',
    contexts: 'Guild · Bot DM · Private Channel',
  },
];

function formatStateLabel(state: BotStatusSnapshot['state']): { label: string; className: string } {
  switch (state) {
    case 'serverless':
      return { label: 'Serverless HTTP Ready', className: 'text-emerald-700' };
    case 'online':
      return { label: 'Gateway Connected', className: 'text-emerald-700' };
    case 'connecting':
      return { label: 'Connecting', className: 'text-amber-700' };
    case 'error':
      return { label: 'Connection Error', className: 'text-red-700' };
    default:
      return { label: 'Setup Required', className: 'text-slate-600' };
  }
}

export function CommandsView({ status, isLoading, onRefresh, onOpenSetup }: CommandsViewProps) {
  const [syncing, setSyncing] = useState(false);
  const [syncNotice, setSyncNotice] = useState<string | null>(null);
  const stateInfo = formatStateLabel(status?.state ?? 'unconfigured');

  const handleSyncCommands = async () => {
    setSyncing(true);
    setSyncNotice(null);
    try {
      const res = await fetch('/api/bot/sync-commands', { method: 'POST' });
      const data = (await res.json()) as { ok: boolean; count?: number; error?: string };
      if (data.ok) {
        setSyncNotice(`Synced ${data.count ?? 4} global slash commands via Discord REST.`);
        onRefresh();
      } else {
        setSyncNotice(data.error || 'Failed to sync commands');
      }
    } catch {
      setSyncNotice('Failed to reach server');
    } finally {
      setSyncing(false);
    }
  };

  return (
    <div className="space-y-8">
      {/* Runtime Status Summary */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">Discord Bot Runtime</h2>
            <p className="text-sm text-slate-500">
              {status?.mode === 'serverless'
                ? 'Running in serverless HTTP Interactions mode — scales to zero cleanly without a persistent WebSocket.'
                : 'Live status of the Discord bot runtime and registered slash commands.'}
            </p>
          </div>
          <div className="flex items-center gap-2">
            {status?.tokenConfigured && (
              <button
                type="button"
                onClick={handleSyncCommands}
                disabled={syncing}
                className="px-3.5 py-1.5 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {syncing ? 'Syncing...' : 'Sync Slash Commands'}
              </button>
            )}
            {status && !status.publicKeyConfigured && (
              <button
                type="button"
                onClick={onOpenSetup}
                className="px-3.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Enable Serverless
              </button>
            )}
            <button
              type="button"
              onClick={onRefresh}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-6">
          <div>
            <div className="text-xs text-slate-500">Runtime Mode</div>
            <div className={`mt-1 text-base font-semibold ${stateInfo.className}`}>
              {stateInfo.label}
            </div>
            {status?.botTag && (
              <div className="mt-0.5 text-xs font-mono text-slate-500 truncate">{status.botTag}</div>
            )}
          </div>
          <div>
            <div className="text-xs text-slate-500">Ed25519 Signature Key</div>
            <div className="mt-1 text-base font-semibold text-slate-900">
              {status?.publicKeyConfigured ? 'Configured' : 'Not Set'}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500">Slash Commands</div>
            <div className="mt-1 text-base font-semibold font-mono tabular-nums text-slate-900">
              {status?.commandsRegistered ?? 0} / 4
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500">Stickers Generated</div>
            <div className="mt-1 text-base font-semibold font-mono tabular-nums text-slate-900">
              {status?.stickersGenerated ?? 0}
            </div>
          </div>
        </div>

        {syncNotice && (
          <div className="p-3 rounded-lg border border-slate-200 bg-slate-50 text-xs text-slate-700">
            {syncNotice}
          </div>
        )}

        {status?.errorMessage && (
          <div className="p-3.5 rounded-lg border border-red-200 bg-red-50 text-xs text-red-700">
            {status.errorMessage}
          </div>
        )}
      </section>

      {/* Command Specification Table */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-100">
          <h2 className="text-lg font-semibold text-slate-900">Registered Slash Commands</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                <th className="py-3 px-6">Command</th>
                <th className="py-3 px-6">Behavior</th>
                <th className="py-3 px-6">Options</th>
                <th className="py-3 px-6">Contexts</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {SLASH_COMMANDS.map((cmd) => (
                <tr key={cmd.name} className="hover:bg-slate-50/60">
                  <td className="py-3.5 px-6 font-mono font-semibold text-slate-900 whitespace-nowrap">
                    {cmd.name}
                  </td>
                  <td className="py-3.5 px-6 text-slate-600 max-w-md">{cmd.description}</td>
                  <td className="py-3.5 px-6 font-mono text-xs text-slate-600">{cmd.options}</td>
                  <td className="py-3.5 px-6 text-xs text-slate-500 whitespace-nowrap">
                    {cmd.contexts}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Real Activity Log */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
          <h2 className="text-lg font-semibold text-slate-900">Recent Activity</h2>
          <span className="text-xs text-slate-500 font-mono tabular-nums">
            {status?.recentActivity.length ?? 0} events
          </span>
        </div>
        {status && status.recentActivity.length > 0 ? (
          <div className="divide-y divide-slate-100">
            {status.recentActivity.map((entry) => (
              <div
                key={entry.id}
                className="px-6 py-3 flex flex-wrap items-center justify-between gap-4 text-sm"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="font-mono text-xs font-semibold text-slate-900">
                    {entry.command}
                  </span>
                  <span className="text-slate-600 truncate">{entry.summary}</span>
                </div>
                <div className="text-xs text-slate-400 font-mono tabular-nums flex items-center gap-2 shrink-0">
                  <span>{entry.source}</span>
                  <span aria-hidden="true">·</span>
                  <span>{new Date(entry.timestamp).toLocaleTimeString()}</span>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="px-6 py-10 text-center text-sm text-slate-500">
            No command events recorded yet. Download a sticker in the Studio or run a slash command in Discord.
          </div>
        )}
      </section>
    </div>
  );
}

interface SetupGuideProps {
  status: BotStatusSnapshot | null;
}

export function SetupGuide({ status }: SetupGuideProps) {
  const [copiedInvite, setCopiedInvite] = useState(false);
  const [copiedEndpoint, setCopiedEndpoint] = useState(false);

  const endpointUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/api/discord/interactions`
      : status?.interactionsEndpointUrl ?? '/api/discord/interactions';

  const handleCopyInvite = async () => {
    if (!status?.inviteUrl) return;
    try {
      await navigator.clipboard.writeText(status.inviteUrl);
      setCopiedInvite(true);
      window.setTimeout(() => setCopiedInvite(false), 1800);
    } catch {
      // Clipboard API unavailable
    }
  };

  const handleCopyEndpoint = async () => {
    try {
      await navigator.clipboard.writeText(endpointUrl);
      setCopiedEndpoint(true);
      window.setTimeout(() => setCopiedEndpoint(false), 1800);
    } catch {
      // Clipboard API unavailable
    }
  };

  return (
    <div className="max-w-3xl space-y-6">
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">Serverless Discord Bot Setup</h2>
          <p className="text-sm text-slate-500 mt-1">
            Configure Discord HTTP Interactions so Discord calls your server on demand over HTTPS — no 24/7 WebSocket required, works with scale-to-zero Cloud Run hosting.
          </p>
        </div>

        <div className="p-4 rounded-lg border border-slate-200 bg-slate-50 space-y-2">
          <div className="text-xs font-medium text-slate-700">Your Interactions Endpoint URL</div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <code className="font-mono text-xs text-slate-900 break-all">{endpointUrl}</code>
            <button
              type="button"
              onClick={handleCopyEndpoint}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {copiedEndpoint ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
              {copiedEndpoint ? 'Copied' : 'Copy URL'}
            </button>
          </div>
        </div>

        <ol className="space-y-4 text-sm text-slate-700 list-decimal list-inside">
          <li>
            Open your app in the{' '}
            <a
              href="https://discord.com/developers/applications"
              target="_blank"
              rel="noreferrer"
              className="font-medium text-slate-900 underline underline-offset-4 hover:text-slate-700 inline-flex items-center gap-1"
            >
              Discord Developer Portal
              <ExternalLink className="w-3.5 h-3.5" />
            </a>{' '}
            and copy your <span className="font-medium text-slate-900">Public Key</span> from{' '}
            <span className="font-medium text-slate-900">General Information</span>.
          </li>
          <li>
            Open <span className="font-medium text-slate-900">Settings → Secrets</span> in this workspace and add{' '}
            <span className="font-mono text-xs bg-slate-100 px-1.5 py-0.5 rounded text-slate-900">
              DISCORD_PUBLIC_KEY
            </span>{' '}
            (alongside{' '}
            <span className="font-mono text-xs bg-slate-100 px-1.5 py-0.5 rounded text-slate-900">
              DISCORD_TOKEN
            </span>
            ), then restart the server.
          </li>
          <li>
            Publish/deploy your app so the public URL stays reachable when idle, then paste the deployed{' '}
            <span className="font-mono text-xs">/api/discord/interactions</span> URL into{' '}
            <span className="font-medium text-slate-900">General Information → Interactions Endpoint URL</span> and save. Discord will send a signed <span className="font-mono text-xs">PING</span> to verify it.
          </li>
        </ol>

        <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-4">
          {status?.inviteUrl ? (
            <>
              <div className="text-xs text-slate-600">
                Application ready{status.botTag ? ` (${status.botTag})` : ''}. Add it to any server with the invite link.
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleCopyInvite}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {copiedInvite ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedInvite ? 'Copied' : 'Copy Invite URL'}
                </button>
                <a
                  href={status.inviteUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
                >
                  Invite Bot
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            </>
          ) : (
            <div className="text-xs text-slate-500">
              Once <span className="font-mono text-slate-700">DISCORD_TOKEN</span> is configured, a one-click server invite link will appear here automatically.
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
