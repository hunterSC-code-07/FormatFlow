import React, { useState } from 'react';
import { Loader2, Play } from 'lucide-react';
import { useFileQueue } from '../../hooks/useFileQueue';
import {
  submitWorkerFileJob,
  WorkerCapabilities,
  WorkerHealthStatus,
} from '../../services/workerClient';
import { ProcessedArtifact, ToolDefinition } from '../../types/tools';
import { DropZone } from '../DropZone';
import { FileQueueList } from '../FileQueueList';
import { ResultsPanel } from '../ResultsPanel';
import { WorkerStatusBanner } from '../WorkerStatusBanner';

interface WorkerFileToolWorkspaceProps {
  tool: ToolDefinition;
}

function getRequiredCapability(toolId: string): keyof WorkerCapabilities | undefined {
  switch (toolId) {
    case 'compress-pdf':
    case 'pdf-to-pdfa':
      return 'ghostscript';
    case 'repair-pdf':
    case 'unlock-pdf':
    case 'protect-pdf':
      return 'qpdf';
    case 'word-to-pdf':
    case 'powerpoint-to-pdf':
    case 'excel-to-pdf':
      return 'libreoffice';
    case 'exotic-to-jpg':
      return 'imagemagick';
    default:
      return undefined;
  }
}

export const WorkerFileToolWorkspace: React.FC<WorkerFileToolWorkspaceProps> = ({ tool }) => {
  const { items, addFiles, removeItem, clearAll, sortItems } = useFileQueue(tool.multiple);
  const [workerHealth, setWorkerHealth] = useState<WorkerHealthStatus | null>(null);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [results, setResults] = useState<ProcessedArtifact[]>([]);

  // Tool options
  const [compressionLevel, setCompressionLevel] = useState<'extreme' | 'high' | 'regular'>('high');
  const [pdfPassword, setPdfPassword] = useState('');
  const [ownerPassword, setOwnerPassword] = useState('');
  const [exoticFormat, setExoticFormat] = useState<'jpg' | 'png' | 'webp'>('jpg');
  const [exoticQuality, setExoticQuality] = useState(90);

  const handleRun = async () => {
    if (items.length === 0) {
      setError('Add at least one file first.');
      return;
    }
    setProcessing(true);
    setError(null);
    setResults([]);

    try {
      const out: ProcessedArtifact[] = [];
      for (const item of items) {
        if (tool.id === 'compress-pdf') {
          out.push(
            await submitWorkerFileJob('/api/v1/pdf/compress', item.file, {
              level: compressionLevel,
            })
          );
        } else if (tool.id === 'repair-pdf') {
          out.push(await submitWorkerFileJob('/api/v1/pdf/repair', item.file));
        } else if (tool.id === 'pdf-to-pdfa') {
          out.push(await submitWorkerFileJob('/api/v1/pdf/pdfa', item.file));
        } else if (tool.id === 'unlock-pdf') {
          out.push(
            await submitWorkerFileJob('/api/v1/pdf/unlock', item.file, {
              password: pdfPassword,
            })
          );
        } else if (tool.id === 'protect-pdf') {
          if (!pdfPassword.trim()) {
            throw new Error('Enter a password to encrypt the PDF.');
          }
          out.push(
            await submitWorkerFileJob('/api/v1/pdf/protect', item.file, {
              password: pdfPassword,
              owner_password: ownerPassword,
            })
          );
        } else if (
          tool.id === 'word-to-pdf' ||
          tool.id === 'powerpoint-to-pdf' ||
          tool.id === 'excel-to-pdf'
        ) {
          out.push(await submitWorkerFileJob('/api/v1/convert/office-to-pdf', item.file));
        } else if (tool.id === 'exotic-to-jpg') {
          out.push(
            await submitWorkerFileJob('/api/v1/image/convert-exotic', item.file, {
              target_format: exoticFormat,
              quality: exoticQuality,
            })
          );
        }
      }
      setResults(out);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Worker processing failed.');
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div className="space-y-6">
      <WorkerStatusBanner
        requiredCapability={getRequiredCapability(tool.id)}
        onHealthChange={setWorkerHealth}
      />

      <DropZone
        accept={tool.acceptedExtensions.join(',')}
        multiple={tool.multiple}
        label={`Drop ${tool.acceptedExtensions.join(' / ').toUpperCase()} files here`}
        sublabel={tool.shortDescription}
        onFilesSelected={(files) => {
          setResults([]);
          setError(null);
          addFiles(files);
        }}
      />

      <FileQueueList
        items={items}
        allowReorder={false}
        onSort={tool.multiple ? sortItems : undefined}
        onRemove={removeItem}
        onClearAll={() => {
          clearAll();
          setResults([]);
        }}
      />

      <div className="rounded-xl border border-zinc-800 bg-[#111114] p-5 space-y-4">
        <h3 className="text-sm font-semibold uppercase tracking-wider text-zinc-400">
          {tool.name} Options
        </h3>

        {tool.id === 'compress-pdf' && (
          <div className="grid gap-3 sm:grid-cols-3">
            {[
              { id: 'extreme', title: 'Extreme Compression', desc: 'Lowest size, 72 DPI images' },
              { id: 'high', title: 'Recommended (High)', desc: 'Balanced quality & size (150 DPI)' },
              { id: 'regular', title: 'Regular Compression', desc: 'High print quality (300 DPI)' },
            ].map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setCompressionLevel(opt.id as 'extreme' | 'high' | 'regular')}
                className={`text-left rounded-xl border p-3.5 transition-colors ${
                  compressionLevel === opt.id
                    ? 'border-blue-500 bg-blue-500/15 text-white'
                    : 'border-zinc-800 bg-zinc-950 text-zinc-300 hover:border-slate-700'
                }`}
              >
                <p className="text-sm font-semibold">{opt.title}</p>
                <p className="text-xs text-zinc-400 mt-1">{opt.desc}</p>
              </button>
            ))}
          </div>
        )}

        {(tool.id === 'unlock-pdf' || tool.id === 'protect-pdf') && (
          <div className="grid gap-4 sm:grid-cols-2 max-w-xl">
            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1">
                {tool.id === 'unlock-pdf' ? 'Current PDF Password' : 'Open Password (Required)'}
              </label>
              <input
                type="password"
                value={pdfPassword}
                onChange={(e) => setPdfPassword(e.target.value)}
                placeholder="Enter password"
                className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-white"
              />
            </div>
            {tool.id === 'protect-pdf' && (
              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1">
                  Owner Password (Optional)
                </label>
                <input
                  type="password"
                  value={ownerPassword}
                  onChange={(e) => setOwnerPassword(e.target.value)}
                  placeholder="Defaults to Open Password"
                  className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-white"
                />
              </div>
            )}
          </div>
        )}

        {tool.id === 'exotic-to-jpg' && (
          <div className="grid gap-4 sm:grid-cols-2 max-w-lg">
            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1">Target Format</label>
              <select
                value={exoticFormat}
                onChange={(e) => setExoticFormat(e.target.value as 'jpg' | 'png' | 'webp')}
                className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-white"
              >
                <option value="jpg">JPG</option>
                <option value="png">PNG</option>
                <option value="webp">WEBP</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1">
                Quality ({exoticQuality}%)
              </label>
              <input
                type="range"
                min={40}
                max={100}
                value={exoticQuality}
                onChange={(e) => setExoticQuality(Number(e.target.value))}
                className="w-full accent-blue-500"
              />
            </div>
          </div>
        )}

        {error && (
          <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
            {error}
          </div>
        )}

        <button
          type="button"
          disabled={processing || items.length === 0 || workerHealth?.online === false}
          onClick={handleRun}
          className="inline-flex items-center gap-2 rounded-xl bg-zinc-100 px-5 py-2.5 text-xs font-semibold text-zinc-950 hover:bg-white disabled:opacity-40 disabled:pointer-events-none"
        >
          {processing ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Processing in Worker...
            </>
          ) : (
            <>
              <Play className="h-4 w-4" />
              Run {tool.name}
            </>
          )}
        </button>
      </div>

      <ResultsPanel
        artifacts={results}
        zipBaseName={`${tool.slug}_output.zip`}
        onReset={() => setResults([])}
      />
    </div>
  );
};
