import React, { useCallback, useEffect, useState } from 'react';
import { RefreshCw, Sparkles } from 'lucide-react';
import {
  AiHealthStatus,
  fetchAiHealth,
  getAiBaseUrl,
  setAiBaseUrl,
} from '../services/aiClient';

interface AiStatusBannerProps {
  onHealthChange?: (status: AiHealthStatus) => void;
}

export const AiStatusBanner: React.FC<AiStatusBannerProps> = ({ onHealthChange }) => {
  const [urlInput, setUrlInput] = useState(getAiBaseUrl());
  const [health, setHealth] = useState<AiHealthStatus | null>(null);
  const [checking, setChecking] = useState(false);

  const checkNow = useCallback(
    async (targetUrl = urlInput) => {
      setChecking(true);
      const status = await fetchAiHealth(targetUrl);
      setHealth(status);
      onHealthChange?.(status);
      setChecking(false);
    },
    [urlInput, onHealthChange]
  );

  useEffect(() => {
    void checkNow(getAiBaseUrl());
  }, [checkNow]);

  return (
    <div className="rounded-xl border border-zinc-800 bg-[#111114] p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-800 bg-zinc-950 text-zinc-300">
            <Sparkles className="h-4 w-4" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-zinc-100">Python AI Service</span>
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
                ? `OCR: ${health.capabilities?.tesseract ? 'Tesseract' : 'Text Fallback'} · Cutout: ${
                    health.capabilities?.rembg ? 'rembg' : 'Matte'
                  } · LLM: ${health.capabilities?.llm_configured ? 'API Key' : 'Extractive'}`
                : 'Start AI service on :8001 via docker compose up --build'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <input
            type="url"
            value={urlInput}
            onChange={(e) => setUrlInput(e.target.value)}
            className="w-48 rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 font-mono text-[11px] text-zinc-200 focus:border-zinc-600 focus:outline-none"
            placeholder="http://localhost:8001"
          />
          <button
            type="button"
            disabled={checking}
            onClick={() => {
              const saved = setAiBaseUrl(urlInput);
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
    </div>
  );
};
