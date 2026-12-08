import React, { useState } from 'react';
import { Loader2, Scissors } from 'lucide-react';
import { splitPdf, SplitPdfOptions } from '../../engines/pdfEngine';
import { useFileQueue } from '../../hooks/useFileQueue';
import { ProcessedArtifact, ToolDefinition } from '../../types/tools';
import { readFileAsUint8Array } from '../../utils/fileHelpers';
import { DropZone } from '../DropZone';
import { FileQueueList } from '../FileQueueList';
import { ResultsPanel } from '../ResultsPanel';

interface PdfSplitWorkspaceProps {
  tool: ToolDefinition;
}

export const PdfSplitWorkspace: React.FC<PdfSplitWorkspaceProps> = ({ tool }) => {
  const { items, addFiles, removeItem, clearAll } = useFileQueue(false);
  const [mode, setMode] = useState<SplitPdfOptions['mode']>('ranges');
  const [ranges, setRanges] = useState('1-2');
  const [interval, setInterval] = useState(2);
  const [mergeRangesIntoOne, setMergeRangesIntoOne] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [results, setResults] = useState<ProcessedArtifact[]>([]);

  const activeFile = items[0];

  const handleSplit = async () => {
    if (!activeFile) return;
    setProcessing(true);
    setError(null);
    setResults([]);
    try {
      const data = await readFileAsUint8Array(activeFile.file);
      const out = await splitPdf(data, {
        mode,
        ranges,
        interval,
        baseName: activeFile.name,
        mergeRangesIntoOne,
      });
      setResults(out);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to split PDF.');
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div className="space-y-6">
      <DropZone
        accept=".pdf"
        multiple={false}
        label="Drop a PDF file to split"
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
        onRemove={removeItem}
        onClearAll={() => {
          clearAll();
          setResults([]);
        }}
      />

      <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold uppercase tracking-wider text-slate-400">
            Split Strategy
          </h3>
          {activeFile?.pageCount && (
            <span className="rounded-full bg-indigo-500/15 px-3 py-1 text-xs font-medium text-indigo-300">
              Document has {activeFile.pageCount} pages
            </span>
          )}
        </div>

        <div className="flex flex-wrap gap-2">
          {[
            { id: 'ranges', label: 'Custom Page Ranges' },
            { id: 'all-pages', label: 'Extract Every Page' },
            { id: 'fixed-interval', label: 'Fixed Page Interval' },
          ].map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setMode(opt.id as SplitPdfOptions['mode'])}
              className={`rounded-xl px-4 py-2 text-sm font-medium border transition-colors ${
                mode === opt.id
                  ? 'border-indigo-500 bg-indigo-500/20 text-indigo-200'
                  : 'border-slate-700 bg-slate-950 text-slate-300 hover:bg-slate-800'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        {mode === 'ranges' && (
          <div className="space-y-3 max-w-lg">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                Page Ranges (comma-separated, e.g. <code className="text-indigo-300">1-3, 4, 5-8</code>)
              </label>
              <input
                type="text"
                value={ranges}
                onChange={(e) => setRanges(e.target.value)}
                placeholder="1-3, 5, 6-8"
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-indigo-500 focus:outline-none"
              />
            </div>
            <label className="flex items-center gap-2 text-sm text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={mergeRangesIntoOne}
                onChange={(e) => setMergeRangesIntoOne(e.target.checked)}
                className="rounded border-slate-700 bg-slate-950 text-indigo-500"
              />
              Merge all specified ranges into a single PDF
            </label>
          </div>
        )}

        {mode === 'fixed-interval' && (
          <div className="max-w-xs">
            <label className="block text-xs font-medium text-slate-300 mb-1">
              Pages per split file
            </label>
            <input
              type="number"
              min={1}
              value={interval}
              onChange={(e) => setInterval(Math.max(1, Number(e.target.value) || 1))}
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
            />
          </div>
        )}

        {error && (
          <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
            {error}
          </div>
        )}

        <button
          type="button"
          disabled={processing || !activeFile}
          onClick={handleSplit}
          className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-6 py-3 text-sm font-semibold text-white hover:from-indigo-500 hover:to-violet-500 disabled:opacity-40 disabled:pointer-events-none"
        >
          {processing ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Splitting PDF...
            </>
          ) : (
            <>
              <Scissors className="h-4 w-4" />
              Split PDF
            </>
          )}
        </button>
      </div>

      <ResultsPanel
        artifacts={results}
        zipBaseName={activeFile ? `${activeFile.name.replace(/\.pdf$/i, '')}_split.zip` : 'split.zip'}
        onReset={() => setResults([])}
      />
    </div>
  );
};
