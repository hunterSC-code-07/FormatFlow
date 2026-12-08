import React, { useState } from 'react';
import { Archive, CheckCircle2, Download, RefreshCw } from 'lucide-react';
import { ProcessedArtifact } from '../types/tools';
import {
  createZipFromArtifacts,
  downloadUint8Array,
  formatBytes,
  getCompressionRatioText,
} from '../utils/fileHelpers';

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

  if (artifacts.length === 0) return null;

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
    <div className="rounded-2xl border border-emerald-500/30 bg-emerald-950/20 p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/20 text-emerald-400">
            <CheckCircle2 className="h-5 w-5" />
          </div>
          <div>
            <h3 className="text-base font-semibold text-white">
              Ready ({artifacts.length} {artifacts.length === 1 ? 'file' : 'files'})
            </h3>
            <p className="text-xs text-emerald-300/80">
              Processed locally in browser memory
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {artifacts.length > 1 && (
            <button
              type="button"
              onClick={handleDownloadAllZip}
              disabled={zipping}
              className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-500 transition-colors disabled:opacity-50"
            >
              <Archive className="h-4 w-4" />
              {zipping ? 'Creating ZIP...' : 'Download All (.zip)'}
            </button>
          )}
          {onReset && (
            <button
              type="button"
              onClick={onReset}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-medium text-slate-200 hover:bg-slate-700"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Clear Results
            </button>
          )}
        </div>
      </div>

      <div className="space-y-2.5">
        {artifacts.map((art) => {
          const ratioText = getCompressionRatioText(art.originalSize, art.size);
          return (
            <div
              key={art.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-900/90 p-3"
            >
              <div className="flex min-w-0 items-center gap-3">
                {art.previewUrl && art.mimeType.startsWith('image/') && (
                  <img
                    src={art.previewUrl}
                    alt={art.filename}
                    className="h-12 w-12 shrink-0 rounded-lg object-cover border border-slate-700"
                  />
                )}
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-white">{art.filename}</p>
                  <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-slate-400">
                    <span>{formatBytes(art.size)}</span>
                    {art.originalSize && (
                      <span className="text-slate-500">
                        from {formatBytes(art.originalSize)}
                      </span>
                    )}
                    {ratioText && (
                      <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 font-medium text-emerald-300">
                        {ratioText}
                      </span>
                    )}
                    {art.meta && <span className="text-slate-400">· {art.meta}</span>}
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => downloadUint8Array(art.data, art.filename, art.mimeType)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-500 transition-colors"
              >
                <Download className="h-4 w-4" />
                Download
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
};
