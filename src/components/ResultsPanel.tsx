import React, { useEffect, useState } from 'react';
import { Archive, Check, Download, RefreshCw, Trash2 } from 'lucide-react';
import { deleteAiJob } from '../services/aiClient';
import { deleteWorkerJob } from '../services/workerClient';
import { ProcessedArtifact } from '../types/tools';
import {
  createZipFromArtifacts,
  downloadUint8Array,
  formatBytes,
  getCompressionRatioText,
} from '../utils/fileHelpers';
import { CloudExportButtons } from './CloudImportExport';

interface ResultsPanelProps {
  artifacts: ProcessedArtifact[];
  zipBaseName?: string;
  onReset?: () => void;
}

export const ResultsPanel: React.FC<ResultsPanelProps> = ({
  artifacts,
  zipBaseName = 'formatflow_results.zip',
  onReset,
}) => {
  const [zipping, setZipping] = useState(false);
  const [purgedIds, setPurgedIds] = useState<Set<string>>(new Set());

  useEffect(() => {
    return () => {
      for (const art of artifacts) {
        if (art.previewUrl) {
          URL.revokeObjectURL(art.previewUrl);
        }
      }
    };
  }, [artifacts]);

  if (artifacts.length === 0) return null;

  const handlePurgeServerJob = async (artifact: ProcessedArtifact) => {
    if (!artifact.serverJobId) return;
    const ok = artifact.id.startsWith('ai_')
      ? await deleteAiJob(artifact.serverJobId)
      : await deleteWorkerJob(artifact.serverJobId);
    if (ok) {
      setPurgedIds((prev) => new Set(prev).add(artifact.serverJobId!));
    }
  };

  const handleDownloadAllZip = async () => {
    setZipping(true);
    try {
      const zipArtifact = await createZipFromArtifacts(artifacts, zipBaseName);
      downloadUint8Array(zipArtifact.data, zipArtifact.filename, zipArtifact.mimeType);
    } finally {
      setZipping(false);
    }
  };

  return (
    <div className="rounded-xl border border-emerald-500/30 bg-[#111114] overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-800/80 px-4 py-3">
        <div className="flex items-center gap-2.5">
          <span className="flex h-6 w-6 items-center justify-center rounded-md bg-emerald-500/15 text-emerald-400">
            <Check className="h-3.5 w-3.5" />
          </span>
          <div>
            <h3 className="text-xs font-semibold text-zinc-100">
              Output Ready ({artifacts.length} {artifacts.length === 1 ? 'file' : 'files'})
            </h3>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {artifacts.length > 1 && (
            <button
              type="button"
              onClick={handleDownloadAllZip}
              disabled={zipping}
              className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-100 px-3 py-1.5 text-xs font-semibold text-zinc-950 hover:bg-white disabled:opacity-50"
            >
              <Archive className="h-3.5 w-3.5" />
              {zipping ? 'Packing ZIP...' : 'Download All (.zip)'}
            </button>
          )}
          {onReset && (
            <button
              type="button"
              onClick={onReset}
              className="inline-flex items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 text-xs font-medium text-zinc-400 hover:text-zinc-200"
            >
              <RefreshCw className="h-3 w-3" />
              Reset
            </button>
          )}
        </div>
      </div>

      <div className="divide-y divide-zinc-800/70">
        {artifacts.map((art) => {
          const ratioText = getCompressionRatioText(art.originalSize, art.size);
          return (
            <div
              key={art.id}
              className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
            >
              <div className="flex min-w-0 items-center gap-3">
                {art.previewUrl && art.mimeType.startsWith('image/') && (
                  <img
                    src={art.previewUrl}
                    alt={art.filename}
                    className="h-11 w-11 shrink-0 rounded-md object-cover border border-zinc-800"
                  />
                )}
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-zinc-100">{art.filename}</p>
                  <div className="mt-0.5 flex flex-wrap items-center gap-2 font-mono text-[11px] text-zinc-500 tabular-nums">
                    <span className="text-zinc-300">{formatBytes(art.size)}</span>
                    {art.originalSize && <span>/ {formatBytes(art.originalSize)}</span>}
                    {ratioText && (
                      <span className="rounded border border-emerald-500/25 bg-emerald-500/10 px-1.5 py-0.5 text-[10px] font-medium text-emerald-400">
                        {ratioText}
                      </span>
                    )}
                    {art.meta && <span className="font-sans text-zinc-500">· {art.meta}</span>}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {art.serverJobId && (
                  <button
                    type="button"
                    disabled={purgedIds.has(art.serverJobId)}
                    onClick={() => void handlePurgeServerJob(art)}
                    title="Immediately delete temporary file from server"
                    className="inline-flex items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 text-xs font-medium text-zinc-400 hover:border-rose-500/40 hover:text-rose-300 disabled:opacity-40"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    {purgedIds.has(art.serverJobId) ? 'Purged' : 'Purge'}
                  </button>
                )}

                <CloudExportButtons artifact={art} />

                <button
                  type="button"
                  onClick={() => downloadUint8Array(art.data, art.filename, art.mimeType)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3.5 py-1.5 text-xs font-semibold text-zinc-950 hover:bg-emerald-400 transition-colors"
                >
                  <Download className="h-3.5 w-3.5" />
                  Download
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
