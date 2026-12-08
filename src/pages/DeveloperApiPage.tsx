import React, { useCallback, useEffect, useState } from 'react';
import { Copy, KeyRound, Play, Plus, RefreshCw, Terminal, Trash2 } from 'lucide-react';
import {
  ApiKeySummary,
  createApiKey,
  fetchGatewayHealth,
  GatewayHealth,
  getGatewayBaseUrl,
  listApiKeys,
  revokeApiKey,
  setGatewayBaseUrl,
  testPublicToolsEndpoint,
} from '../services/gatewayClient';

export const DeveloperApiPage: React.FC = () => {
  const [gwUrl, setGwUrl] = useState(getGatewayBaseUrl());
  const [health, setHealth] = useState<GatewayHealth | null>(null);
  const [keys, setKeys] = useState<ApiKeySummary[]>([]);
  const [newKeyName, setNewKeyName] = useState('Production Backend');
  const [newKeyRpm, setNewKeyRpm] = useState(120);
  const [createdSecret, setCreatedSecret] = useState<string | null>(null);
  const [probeKey, setProbeKey] = useState('');
  const [probeResponse, setProbeResponse] = useState<string | null>(null);
  const [sdkLang, setSdkLang] = useState<'curl' | 'python' | 'ts'>('curl');
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async (url = gwUrl) => {
    const h = await fetchGatewayHealth(url);
    setHealth(h);
    if (h.online) {
      try {
        setKeys(await listApiKeys());
      } catch {
        // ignore
      }
    }
  }, [gwUrl]);

  useEffect(() => {
    void refresh(getGatewayBaseUrl());
  }, [refresh]);

  const handleCreateKey = async () => {
    setError(null);
    setCreatedSecret(null);
    try {
      const created = await createApiKey(
        newKeyName.trim() || 'API Key',
        ['pdf:write', 'image:write', 'ai:read'],
        newKeyRpm
      );
      if (created.api_key) {
        setCreatedSecret(created.api_key);
        setProbeKey(created.api_key);
      }
      setKeys(await listApiKeys());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create API key.');
    }
  };

  const handleRevoke = async (id: string) => {
    try {
      await revokeApiKey(id);
      setKeys(await listApiKeys());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to revoke key.');
    }
  };

  const handleProbe = async () => {
    setError(null);
    try {
      const out = await testPublicToolsEndpoint(probeKey.trim());
      setProbeResponse(JSON.stringify(out, null, 2));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Endpoint probe failed.');
    }
  };

  const base = gwUrl;
  const snippets: Record<'curl' | 'python' | 'ts', string> = {
    curl: `curl -X POST "${base}/v1/pdf/compress" \\\n  -H "X-API-Key: ${probeKey || 'ff_live_your_key'}" \\\n  -F "file=@report.pdf" \\\n  -F "level=high"`,
    python: `import httpx\n\nwith open("report.pdf", "rb") as f:\n    r = httpx.post(\n        "${base}/v1/pdf/compress",\n        headers={"X-API-Key": "${probeKey || 'ff_live_your_key'}"},\n        files={"file": f},\n        data={"level": "high"},\n    )\nprint(r.json())`,
    ts: `const form = new FormData();\nform.append("file", pdfBlob, "report.pdf");\nform.append("level", "high");\n\nconst res = await fetch("${base}/v1/pdf/compress", {\n  method: "POST",\n  headers: { "X-API-Key": "${probeKey || 'ff_live_your_key'}" },\n  body: form,\n});\nconsole.log(await res.json());`,
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-7 sm:px-6 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-zinc-800/80 pb-5">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-widest text-zinc-500 mb-1">
            Phase 4 · Ecosystem
          </p>
          <h1 className="text-2xl font-semibold tracking-tight text-white">Developer API</h1>
          <p className="mt-1 text-sm text-zinc-400">
            Manage scoped API keys, rate limits, and integrate FormatFlow processing into external
            apps.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <input
            type="url"
            value={gwUrl}
            onChange={(e) => setGwUrl(e.target.value)}
            className="w-48 rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 font-mono text-xs text-zinc-200"
          />
          <button
            type="button"
            onClick={() => {
              const saved = setGatewayBaseUrl(gwUrl);
              setGwUrl(saved);
              void refresh(saved);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-[#111114] px-3 py-1.5 text-xs text-zinc-300 hover:border-zinc-700"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            {health?.online ? 'Gateway Online' : 'Reconnect'}
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs text-rose-200">
          {error}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left: API Keys */}
        <div className="lg:col-span-6 space-y-4">
          <div className="rounded-xl border border-zinc-800 bg-[#111114] p-5 space-y-4">
            <div className="flex items-center gap-2">
              <KeyRound className="h-4 w-4 text-zinc-400" />
              <h2 className="text-sm font-semibold text-white">Issue API Key</h2>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <input
                type="text"
                value={newKeyName}
                onChange={(e) => setNewKeyName(e.target.value)}
                placeholder="Key name"
                className="sm:col-span-2 rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-white"
              />
              <input
                type="number"
                min={1}
                max={5000}
                value={newKeyRpm}
                onChange={(e) => setNewKeyRpm(Number(e.target.value) || 60)}
                placeholder="RPM"
                className="rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 font-mono text-xs text-white"
              />
            </div>

            <button
              type="button"
              disabled={!health?.online}
              onClick={handleCreateKey}
              className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-100 px-4 py-2 text-xs font-semibold text-zinc-950 hover:bg-white disabled:opacity-40"
            >
              <Plus className="h-3.5 w-3.5" />
              Create API Key
            </button>

            {createdSecret && (
              <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 space-y-1.5">
                <p className="text-[11px] font-medium text-emerald-300">
                  Copy your secret key now — it is hashed at rest and won&apos;t be shown again:
                </p>
                <div className="flex items-center justify-between gap-2">
                  <code className="truncate font-mono text-xs text-white">{createdSecret}</code>
                  <button
                    type="button"
                    onClick={() => void navigator.clipboard?.writeText(createdSecret)}
                    className="rounded border border-zinc-700 bg-zinc-900 px-2 py-1 text-[11px] text-zinc-200"
                  >
                    <Copy className="h-3 w-3" />
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="rounded-xl border border-zinc-800 bg-[#111114] overflow-hidden">
            <div className="border-b border-zinc-800 px-4 py-3 text-xs font-semibold text-zinc-300">
              Active &amp; Revoked Keys ({keys.length})
            </div>
            {keys.length === 0 ? (
              <p className="p-5 text-xs text-zinc-500">
                {health?.online
                  ? 'No API keys issued yet.'
                  : 'Start Gateway service on port 8080 to manage API keys.'}
              </p>
            ) : (
              <ul className="divide-y divide-zinc-800/80 text-xs">
                {keys.map((k) => (
                  <li key={k.id} className="flex items-center justify-between gap-3 px-4 py-3">
                    <div>
                      <p className="font-medium text-zinc-100">
                        {k.name}{' '}
                        {k.revoked && (
                          <span className="ml-1.5 rounded bg-rose-500/15 px-1.5 py-0.5 font-mono text-[10px] text-rose-300">
                            REVOKED
                          </span>
                        )}
                      </p>
                      <p className="font-mono text-[11px] text-zinc-500 tabular-nums">
                        {k.key_prefix} · {k.rate_limit_rpm} rpm · {k.request_count} reqs
                      </p>
                    </div>
                    {!k.revoked && (
                      <button
                        type="button"
                        onClick={() => void handleRevoke(k.id)}
                        className="rounded p-1.5 text-zinc-500 hover:text-rose-300"
                        title="Revoke key"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        {/* Right: SDK Snippets & Live Tester */}
        <div className="lg:col-span-6 space-y-4">
          <div className="rounded-xl border border-zinc-800 bg-[#111114] p-5 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Terminal className="h-4 w-4 text-zinc-400" />
                <h2 className="text-sm font-semibold text-white">SDK Quickstart</h2>
              </div>
              <div className="flex gap-1 rounded-lg border border-zinc-800 bg-zinc-950 p-0.5 text-[11px]">
                {(['curl', 'python', 'ts'] as const).map((l) => (
                  <button
                    key={l}
                    type="button"
                    onClick={() => setSdkLang(l)}
                    className={`rounded-md px-2.5 py-1 font-mono uppercase ${
                      sdkLang === l ? 'bg-zinc-800 text-white' : 'text-zinc-500'
                    }`}
                  >
                    {l}
                  </button>
                ))}
              </div>
            </div>
            <pre className="overflow-x-auto rounded-lg border border-zinc-800 bg-zinc-950 p-3.5 font-mono text-xs text-zinc-300">
              {snippets[sdkLang]}
            </pre>
          </div>

          <div className="rounded-xl border border-zinc-800 bg-[#111114] p-5 space-y-3">
            <h2 className="text-sm font-semibold text-white">Live `/v1/tools` Probe</h2>
            <div className="flex gap-2">
              <input
                type="text"
                value={probeKey}
                onChange={(e) => setProbeKey(e.target.value)}
                placeholder="Paste ff_live_... key"
                className="flex-1 rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 font-mono text-xs text-white"
              />
              <button
                type="button"
                disabled={!health?.online || !probeKey.trim()}
                onClick={handleProbe}
                className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-100 px-4 py-2 text-xs font-semibold text-zinc-950 hover:bg-white disabled:opacity-40"
              >
                <Play className="h-3.5 w-3.5" />
                Test
              </button>
            </div>
            {probeResponse && (
              <pre className="max-h-52 overflow-y-auto rounded-lg border border-zinc-800 bg-zinc-950 p-3 font-mono text-[11px] text-emerald-300">
                {probeResponse}
              </pre>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
