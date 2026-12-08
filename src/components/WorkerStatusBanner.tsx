import React, { useCallback, useEffect, useState } from 'react';
import { RefreshCw, Server, Terminal } from 'lucide-react';
import {
  fetchWorkerHealth,
  getWorkerBaseUrl,
  setWorkerBaseUrl,
  WorkerCapabilities,
  WorkerHealthStatus,
} from '../services/workerClient';

interface WorkerStatusBannerProps {
  requiredCapability?: keyof WorkerCapabilities;
  onHealthChange?: (status: WorkerHealthStatus) => void;
}

export const WorkerStatusBanner: React.FC<WorkerStatusBannerProps> = ({
  requiredCapability,
  onHealthChange,
}) => {
  const [urlInput, setUrlInput] = useState(getWorkerBaseUrl());
  const [health, setHealth] = useState<WorkerHealthStatus | null>(null);
  const [checking, setChecking] = useState(false);

  const checkNow = useCallback(
    async (targetUrl = urlInput) => {
      setChecking(true);
      const status = await fetchWorkerHealth(targetUrl);
      setHealth(status);
      onHealthChange?.(status);
      setChecking(false);
    },
    [urlInput, onHealthChange]
  );

  useEffect(() => {
    void checkNow(getWorkerBaseUrl());
  }, [checkNow]);

  const capabilityReady =
    !requiredCapability || Boolean(health?.capabilities?.[requiredCapability]);

  return (
    <div className="rounded-xl border border-zinc-800 bg-[#111114] p-3.5 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-800 bg-zinc-950 text-zinc-300">
            <Server className="h-4 w-4" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-zinc-100">CLI Worker Engine</span>
              <span
                className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 font-mono text-[10px] font-medium ${
                  health?.online
                    ? 'border-emerald-500/25 bg-emerald-500/10 text-emerald-400'
                    : 'border-amber-500/25 bg-amber-500/10 text-amber-300'
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    health?.online ? 'bg-emerald-400' : 'bg-amber-300'
                  }`}
                />
                {health === null ? 'CHECKING' : health.online ? 'ONLINE' : 'OFFLINE'}
              </span>
            </div>
            <p className="text-[11px] text-zinc-500">
              {health?.online
                ? `Auto-purge TTL: ${Math.round((health.ttlSeconds ?? 5400) / 60)}m · Instant purge supported`
                : 'Start worker container with docker compose up --build'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <input
            type="url"
            value={urlInput}
            onChange={(e) => setUrlInput(e.target.value)}
            className="w-48 rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 font-mono text-[11px] text-zinc-200 focus:border-zinc-600 focus:outline-none"
            placeholder="http://localhost:8000"
          />
          <button
            type="button"
            disabled={checking}
            onClick={() => {
              const saved = setWorkerBaseUrl(urlInput);
              setUrlInput(saved);
              void checkNow(saved);
            }}
            className="inline-flex items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 text-xs font-medium text-zinc-300 hover:border-zinc-700 hover:text-white"
          >
            <RefreshCw className={`h-3 w-3 ${checking ? 'animate-spin' : ''}`} />
            Check
          </button>
        </div>
      </div>

      {health?.online && requiredCapability && !capabilityReady && (
        <div className="flex items-center gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
          <Terminal className="h-3.5 w-3.5 shrink-0" />
          <span>
            Binary <code className="font-mono">{requiredCapability}</code> is missing in this host
            runtime. Run via <code className="font-mono">docker compose up --build</code>.
          </span>
        </div>
      )}
    </div>
  );
};
