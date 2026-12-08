import React, { useState } from 'react';
import { Globe, Loader2, Play } from 'lucide-react';
import { submitWorkerJsonJob, WorkerHealthStatus } from '../../services/workerClient';
import { ProcessedArtifact, ToolDefinition } from '../../types/tools';
import { ResultsPanel } from '../ResultsPanel';
import { WorkerStatusBanner } from '../WorkerStatusBanner';

interface HtmlRenderWorkspaceProps {
  tool: ToolDefinition;
}

export const HtmlRenderWorkspace: React.FC<HtmlRenderWorkspaceProps> = ({ tool }) => {
  const isPdf = tool.id === 'html-to-pdf';
  const [url, setUrl] = useState('https://example.com');
  const [viewport, setViewport] = useState<'desktop' | 'tablet' | 'mobile'>('desktop');
  const [pdfFormat, setPdfFormat] = useState<'A4' | 'Letter'>('A4');
  const [imageFormat, setImageFormat] = useState<'png' | 'jpeg'>('png');
  const [fullPage, setFullPage] = useState(true);
  const [workerHealth, setWorkerHealth] = useState<WorkerHealthStatus | null>(null);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [results, setResults] = useState<ProcessedArtifact[]>([]);

  const handleRender = async () => {
    if (!url.trim()) {
      setError('Enter a valid http:// or https:// URL.');
      return;
    }
    setProcessing(true);
    setError(null);
    setResults([]);
    try {
      const endpoint = isPdf ? '/api/v1/convert/html-to-pdf' : '/api/v1/convert/html-to-image';
      const artifact = await submitWorkerJsonJob(endpoint, {
        url: url.trim(),
        viewport,
        full_page: fullPage,
        pdf_format: pdfFormat,
        image_format: imageFormat,
      });
      setResults([artifact]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to render URL.');
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div className="space-y-6">
      <WorkerStatusBanner requiredCapability="playwright" onHealthChange={setWorkerHealth} />

      <div className="rounded-xl border border-zinc-800 bg-[#111114] p-6 space-y-5">
        <div>
          <label className="block text-xs font-medium text-zinc-300 mb-1.5">
            Public Webpage URL
          </label>
          <div className="relative">
            <Globe className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
            <input
              type="url"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://example.com"
              className="w-full rounded-xl border border-zinc-800 bg-zinc-950 pl-10 pr-4 py-2.5 text-sm text-white focus:border-indigo-500 focus:outline-none"
            />
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label className="block text-xs font-medium text-zinc-300 mb-1">Viewport</label>
            <select
              value={viewport}
              onChange={(e) => setViewport(e.target.value as 'desktop' | 'tablet' | 'mobile')}
              className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-white"
            >
              <option value="desktop">Desktop (1440 × 900)</option>
              <option value="tablet">Tablet (768 × 1024)</option>
              <option value="mobile">Mobile (390 × 844)</option>
            </select>
          </div>

          {isPdf ? (
            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1">PDF Paper</label>
              <select
                value={pdfFormat}
                onChange={(e) => setPdfFormat(e.target.value as 'A4' | 'Letter')}
                className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-white"
              >
                <option value="A4">A4</option>
                <option value="Letter">US Letter</option>
              </select>
            </div>
          ) : (
            <>
              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1">
                  Image Format
                </label>
                <select
                  value={imageFormat}
                  onChange={(e) => setImageFormat(e.target.value as 'png' | 'jpeg')}
                  className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-white"
                >
                  <option value="png">PNG (Lossless)</option>
                  <option value="jpeg">JPG</option>
                </select>
              </div>
              <div className="flex items-end pb-2">
                <label className="flex items-center gap-2 text-sm text-zinc-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={fullPage}
                    onChange={(e) => setFullPage(e.target.checked)}
                  />
                  Capture full scrollable page
                </label>
              </div>
            </>
          )}
        </div>

        {error && (
          <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
            {error}
          </div>
        )}

        <button
          type="button"
          disabled={processing || workerHealth?.online === false}
          onClick={handleRender}
          className="inline-flex items-center gap-2 rounded-xl bg-zinc-100 px-5 py-2.5 text-xs font-semibold text-zinc-950 hover:bg-white disabled:opacity-40 disabled:pointer-events-none"
        >
          {processing ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Rendering via Chromium...
            </>
          ) : (
            <>
              <Play className="h-4 w-4" />
              Render {isPdf ? 'Webpage to PDF' : 'Webpage to Image'}
            </>
          )}
        </button>
      </div>

      <ResultsPanel artifacts={results} onReset={() => setResults([])} />
    </div>
  );
};
