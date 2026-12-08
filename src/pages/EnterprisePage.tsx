import React, { useCallback, useEffect, useState } from 'react';
import { Building2, Laptop, Lock, Plus, RefreshCw, Save, Trash2, Users } from 'lucide-react';
import {
  buildSsoAuthorizeUrl,
  CorporatePresets,
  DEFAULT_CORPORATE_PRESETS,
  fetchCorporatePresets,
  fetchGatewayHealth,
  fetchSsoConfig,
  GatewayHealth,
  getLocalCorporatePresets,
  inviteTeamMember,
  listTeamMembers,
  removeTeamMember,
  saveLocalCorporatePresets,
  SsoConfig,
  TeamMember,
  updateCorporatePresets,
  updateSsoConfig,
  updateTeamMemberRole,
} from '../services/gatewayClient';
import {
  getNativeRuntimeInfo,
  isTauriDesktopOrMobile,
  TauriRuntimeInfo,
} from '../services/tauriBridge';

export const EnterprisePage: React.FC = () => {
  const [tab, setTab] = useState<'team' | 'presets' | 'sso' | 'desktop'>('presets');
  const [health, setHealth] = useState<GatewayHealth | null>(null);
  const [members, setMembers] = useState<TeamMember[]>([]);
  const [inviteName, setInviteName] = useState('');
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<TeamMember['role']>('member');

  const [presets, setPresets] = useState<CorporatePresets>(() => getLocalCorporatePresets());
  const [sso, setSso] = useState<SsoConfig>({
    enabled: false,
    provider_name: 'Okta / Azure AD / Google OIDC',
    issuer_url: '',
    client_id: '',
    allowed_domain: '',
    enforce_sso: false,
  });
  const [generatedAuthUrl, setGeneratedAuthUrl] = useState<string | null>(null);
  const [nativeInfo, setNativeInfo] = useState<TauriRuntimeInfo | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    const h = await fetchGatewayHealth();
    setHealth(h);
    if (h.online) {
      try {
        const [m, p, s] = await Promise.all([
          listTeamMembers(),
          fetchCorporatePresets(),
          fetchSsoConfig(),
        ]);
        setMembers(m);
        setPresets(p);
        setSso(s);
      } catch {
        // fallback to local presets
      }
    }
    const info = await getNativeRuntimeInfo();
    setNativeInfo(info);
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleSavePresets = async () => {
    setError(null);
    setMessage(null);
    saveLocalCorporatePresets(presets);
    if (health?.online) {
      try {
        const saved = await updateCorporatePresets(presets);
        setPresets(saved);
        setMessage('Corporate presets synced to Gateway and local studio.');
        return;
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to sync presets to Gateway.');
        return;
      }
    }
    setMessage('Corporate presets saved locally (Gateway offline).');
  };

  const handleInvite = async () => {
    setError(null);
    try {
      await inviteTeamMember(inviteName, inviteEmail, inviteRole);
      setInviteName('');
      setInviteEmail('');
      setMembers(await listTeamMembers());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to invite team member.');
    }
  };

  const handleSaveSso = async () => {
    setError(null);
    setMessage(null);
    try {
      const saved = await updateSsoConfig(sso);
      setSso(saved);
      setMessage('SSO OIDC configuration saved.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save SSO config.');
    }
  };

  const handleBuildAuthUrl = async () => {
    setError(null);
    try {
      const res = await buildSsoAuthorizeUrl(`${window.location.origin}/enterprise`);
      setGeneratedAuthUrl(res.authorize_url);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not build OIDC authorize URL.');
    }
  };

  return (
    <div className="mx-auto max-w-5xl px-4 py-7 sm:px-6 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-zinc-800/80 pb-5">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-widest text-zinc-500 mb-1">
            Phase 4 · Enterprise &amp; Cross-Platform
          </p>
          <h1 className="text-2xl font-semibold tracking-tight text-white">
            Team, Presets &amp; SSO Console
          </h1>
          <p className="mt-1 text-sm text-zinc-400">
            Configure corporate watermark/resize defaults, regional processing, OIDC SSO, and
            native Tauri desktop/mobile packaging.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadAll()}
          className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-[#111114] px-3 py-1.5 text-xs text-zinc-300"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          {health?.online ? 'Gateway Online' : 'Gateway Standby'}
        </button>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-1 rounded-lg border border-zinc-800 bg-[#111114] p-1 w-fit">
        {[
          { id: 'presets', label: 'Shared Presets & Region', icon: Building2 },
          { id: 'team', label: 'Team & Roles', icon: Users },
          { id: 'sso', label: 'SSO (OIDC)', icon: Lock },
          { id: 'desktop', label: 'Tauri Desktop & Mobile', icon: Laptop },
        ].map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id as typeof tab)}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                tab === t.id ? 'bg-zinc-800 text-white' : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      {message && (
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-xs text-emerald-300">
          {message}
        </div>
      )}
      {error && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-200">
          {error}
        </div>
      )}

      {tab === 'presets' && (
        <div className="rounded-xl border border-zinc-800 bg-[#111114] p-5 space-y-5">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label className="block text-xs text-zinc-300 mb-1">Default Watermark Text</label>
              <input
                type="text"
                value={presets.watermark_text}
                onChange={(e) => setPresets({ ...presets, watermark_text: e.target.value })}
                className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-white"
              />
            </div>
            <div>
              <label className="block text-xs text-zinc-300 mb-1">
                Standard Resize Width (px)
              </label>
              <input
                type="number"
                value={presets.standard_resize_width}
                onChange={(e) =>
                  setPresets({
                    ...presets,
                    standard_resize_width: Number(e.target.value) || 1600,
                  })
                }
                className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 font-mono text-xs text-white"
              />
            </div>
            <div>
              <label className="block text-xs text-zinc-300 mb-1">Processing Region</label>
              <select
                value={presets.processing_region}
                onChange={(e) =>
                  setPresets({
                    ...presets,
                    processing_region: e.target.value as CorporatePresets['processing_region'],
                  })
                }
                className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-white"
              >
                <option value="local-only">Local-Only (Zero Server Upload)</option>
                <option value="us-east">US-East (Virginia)</option>
                <option value="eu-frankfurt">EU-Central (Frankfurt GDPR)</option>
                <option value="ap-singapore">AP-Southeast (Singapore)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs text-zinc-300 mb-1">Page Number Position</label>
              <select
                value={presets.page_number_position}
                onChange={(e) =>
                  setPresets({
                    ...presets,
                    page_number_position: e.target
                      .value as CorporatePresets['page_number_position'],
                  })
                }
                className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-white"
              >
                <option value="bottom-center">Bottom Center</option>
                <option value="bottom-right">Bottom Right</option>
                <option value="bottom-left">Bottom Left</option>
                <option value="top-center">Top Center</option>
              </select>
            </div>
            <div>
              <label className="block text-xs text-zinc-300 mb-1">
                Watermark Opacity ({Math.round(presets.watermark_opacity * 100)}%)
              </label>
              <input
                type="range"
                min={0.05}
                max={0.9}
                step={0.05}
                value={presets.watermark_opacity}
                onChange={(e) =>
                  setPresets({ ...presets, watermark_opacity: Number(e.target.value) })
                }
                className="w-full accent-blue-500"
              />
            </div>
            <div>
              <label className="block text-xs text-zinc-300 mb-1">Watermark Color</label>
              <input
                type="color"
                value={presets.watermark_color}
                onChange={(e) => setPresets({ ...presets, watermark_color: e.target.value })}
                className="h-9 w-16 rounded border border-zinc-800 bg-zinc-950"
              />
            </div>
          </div>

          <div className="flex gap-2">
            <button
              type="button"
              onClick={handleSavePresets}
              className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-100 px-4 py-2 text-xs font-semibold text-zinc-950 hover:bg-white"
            >
              <Save className="h-3.5 w-3.5" />
              Save Corporate Presets
            </button>
            <button
              type="button"
              onClick={() => setPresets(DEFAULT_CORPORATE_PRESETS)}
              className="rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-zinc-400"
            >
              Reset Defaults
            </button>
          </div>
        </div>
      )}

      {tab === 'team' && (
        <div className="rounded-xl border border-zinc-800 bg-[#111114] p-5 space-y-5">
          <div className="grid gap-3 sm:grid-cols-4">
            <input
              type="text"
              value={inviteName}
              onChange={(e) => setInviteName(e.target.value)}
              placeholder="Full name"
              className="rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-white"
            />
            <input
              type="email"
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
              placeholder="teammate@company.com"
              className="sm:col-span-2 rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-white"
            />
            <div className="flex gap-2">
              <select
                value={inviteRole}
                onChange={(e) => setInviteRole(e.target.value as TeamMember['role'])}
                className="flex-1 rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-2 text-xs text-white"
              >
                <option value="admin">Admin</option>
                <option value="member">Member</option>
                <option value="viewer">Viewer</option>
              </select>
              <button
                type="button"
                disabled={!health?.online}
                onClick={handleInvite}
                className="inline-flex items-center gap-1 rounded-lg bg-zinc-100 px-3 py-2 text-xs font-semibold text-zinc-950 disabled:opacity-40"
              >
                <Plus className="h-3.5 w-3.5" />
                Invite
              </button>
            </div>
          </div>

          <div className="divide-y divide-zinc-800 rounded-lg border border-zinc-800 bg-zinc-950">
            {members.length === 0 ? (
              <p className="p-4 text-xs text-zinc-500">
                Start Gateway on port 8080 to manage workspace team members.
              </p>
            ) : (
              members.map((m) => (
                <div
                  key={m.id}
                  className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 text-xs"
                >
                  <div>
                    <p className="font-medium text-zinc-100">{m.name}</p>
                    <p className="font-mono text-[11px] text-zinc-500">
                      {m.email} · {m.status}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <select
                      value={m.role}
                      onChange={async (e) => {
                        await updateTeamMemberRole(m.id, e.target.value as TeamMember['role']);
                        setMembers(await listTeamMembers());
                      }}
                      className="rounded border border-zinc-800 bg-[#111114] px-2 py-1 text-xs text-zinc-200"
                    >
                      <option value="owner">Owner</option>
                      <option value="admin">Admin</option>
                      <option value="member">Member</option>
                      <option value="viewer">Viewer</option>
                    </select>
                    {m.role !== 'owner' && (
                      <button
                        type="button"
                        onClick={async () => {
                          await removeTeamMember(m.id);
                          setMembers(await listTeamMembers());
                        }}
                        className="p-1 text-zinc-500 hover:text-rose-300"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {tab === 'sso' && (
        <div className="rounded-xl border border-zinc-800 bg-[#111114] p-5 space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs text-zinc-300 mb-1">Provider Name</label>
              <input
                type="text"
                value={sso.provider_name}
                onChange={(e) => setSso({ ...sso, provider_name: e.target.value })}
                className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-white"
              />
            </div>
            <div>
              <label className="block text-xs text-zinc-300 mb-1">Allowed Corporate Domain</label>
              <input
                type="text"
                value={sso.allowed_domain}
                onChange={(e) => setSso({ ...sso, allowed_domain: e.target.value })}
                placeholder="acme.com"
                className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-white"
              />
            </div>
            <div>
              <label className="block text-xs text-zinc-300 mb-1">OIDC Issuer URL</label>
              <input
                type="url"
                value={sso.issuer_url}
                onChange={(e) => setSso({ ...sso, issuer_url: e.target.value })}
                placeholder="https://acme.okta.com"
                className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 font-mono text-xs text-white"
              />
            </div>
            <div>
              <label className="block text-xs text-zinc-300 mb-1">OIDC Client ID</label>
              <input
                type="text"
                value={sso.client_id}
                onChange={(e) => setSso({ ...sso, client_id: e.target.value })}
                className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 font-mono text-xs text-white"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-6 text-xs text-zinc-300">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={sso.enabled}
                onChange={(e) => setSso({ ...sso, enabled: e.target.checked })}
              />
              Enable OIDC Single Sign-On
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={sso.enforce_sso}
                onChange={(e) => setSso({ ...sso, enforce_sso: e.target.checked })}
              />
              Enforce SSO for workspace members
            </label>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={!health?.online}
              onClick={handleSaveSso}
              className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-100 px-4 py-2 text-xs font-semibold text-zinc-950 disabled:opacity-40"
            >
              <Save className="h-3.5 w-3.5" />
              Save SSO Settings
            </button>
            <button
              type="button"
              disabled={!health?.online}
              onClick={handleBuildAuthUrl}
              className="rounded-lg border border-zinc-800 bg-zinc-950 px-3.5 py-2 text-xs text-zinc-200 disabled:opacity-40"
            >
              Generate PKCE S256 Authorize URL
            </button>
          </div>

          {generatedAuthUrl && (
            <div className="rounded-lg border border-zinc-800 bg-zinc-950 p-3 font-mono text-[11px] text-emerald-300 break-all">
              {generatedAuthUrl}
            </div>
          )}
        </div>
      )}

      {tab === 'desktop' && (
        <div className="rounded-xl border border-zinc-800 bg-[#111114] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-white">
              Tauri v2 Native Runtime (Windows / macOS / Linux / iOS / Android)
            </h2>
            <span className="rounded border border-zinc-800 bg-zinc-950 px-2 py-0.5 font-mono text-[11px] text-zinc-300">
              {isTauriDesktopOrMobile() ? 'NATIVE TAURI' : 'BROWSER WEB'}
            </span>
          </div>

          {nativeInfo ? (
            <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 font-mono text-xs text-emerald-300">
              Running natively: {nativeInfo.app_name} v{nativeInfo.version} ({nativeInfo.os}/
              {nativeInfo.arch}) · Offline FS Ready
            </div>
          ) : (
            <div className="space-y-2 text-xs text-zinc-400">
              <p>
                Native Tauri project scaffolded in <code className="font-mono text-zinc-200">src-tauri/</code>{' '}
                reusing the React + TypeScript bundle with native filesystem commands.
              </p>
              <pre className="rounded-lg border border-zinc-800 bg-zinc-950 p-3 font-mono text-xs text-zinc-300">
                {`# Desktop dev / build (requires Rust toolchain)\nnpx @tauri-apps/cli dev\nnpx @tauri-apps/cli build\n\n# Mobile targets\nnpx @tauri-apps/cli android init\nnpx @tauri-apps/cli ios init`}
              </pre>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
