import React, { useState } from 'react';
import { Copy, Loader2, Play, Plus, Trash2 } from 'lucide-react';
import {
  annotatePdfDocument,
  cropPdfMargins,
  PdfAnnotationItem,
  pdfToMarkdown,
} from '../../engines/pdfAdvancedEngine';
import { useFileQueue } from '../../hooks/useFileQueue';
import { ProcessedArtifact, ToolDefinition } from '../../types/tools';
import { generateId, readFileAsUint8Array } from '../../utils/fileHelpers';
import { DropZone } from '../DropZone';
import { FileQueueList } from '../FileQueueList';
import { ResultsPanel } from '../ResultsPanel';

interface PdfMarkdownEditWorkspaceProps {
  tool: ToolDefinition;
}

export const PdfMarkdownEditWorkspace: React.FC<PdfMarkdownEditWorkspaceProps> = ({ tool }) => {
  const { items, addFiles, removeItem, clearAll } = useFileQueue(false);
  const active = items[0];

  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [results, setResults] = useState<ProcessedArtifact[]>([]);

  // Markdown
  const [markdownPreview, setMarkdownPreview] = useState<string | null>(null);

  // Crop PDF
  const [cropTop, setCropTop] = useState(36);
  const [cropRight, setCropRight] = useState(36);
  const [cropBottom, setCropBottom] = useState(36);
  const [cropLeft, setCropLeft] = useState(36);
  const [cropScope, setCropScope] = useState<'all' | 'first'>('all');

  // Edit PDF annotations
  const [annotations, setAnnotations] = useState<PdfAnnotationItem[]>([
    {
      id: generateId('ann'),
      kind: 'text',
      pageIndex: 0,
      xNorm: 0.1,
      yNorm: 0.1,
      text: 'Approved',
      fontSize: 16,
      colorHex: '#4f46e5',
      opacity: 1,
    },
  ]);

  const handleRun = async () => {
    if (!active) {
      setError('Upload a PDF file first.');
      return;
    }
    setProcessing(true);
    setError(null);
    setResults([]);
    setMarkdownPreview(null);

    try {
      const data = await readFileAsUint8Array(active.file);
      if (tool.id === 'pdf-to-markdown') {
        const res = await pdfToMarkdown(data, active.name);
        setMarkdownPreview(res.markdown);
        setResults([res.artifact]);
      } else if (tool.id === 'crop-pdf') {
        const art = await cropPdfMargins(
          data,
          { top: cropTop, right: cropRight, bottom: cropBottom, left: cropLeft },
          cropScope,
          active.name
        );
        setResults([art]);
      } else if (tool.id === 'edit-pdf') {
        const art = await annotatePdfDocument(data, annotations, active.name);
        setResults([art]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'PDF operation failed.');
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div className="space-y-6">
      <DropZone
        accept=".pdf"
        multiple={false}
        label={`Drop a PDF for ${tool.name}`}
        sublabel={tool.shortDescription}
        onFilesSelected={(files) => {
          setResults([]);
          setMarkdownPreview(null);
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
          setMarkdownPreview(null);
        }}
      />

      <div className="rounded-xl border border-zinc-800 bg-[#111114] p-5 space-y-4">
        <h3 className="text-sm font-semibold uppercase tracking-wider text-zinc-400">
          {tool.name} Options
        </h3>

        {tool.id === 'crop-pdf' && (
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-4 max-w-2xl">
              {[
                { label: 'Top (pt)', val: cropTop, set: setCropTop },
                { label: 'Right (pt)', val: cropRight, set: setCropRight },
                { label: 'Bottom (pt)', val: cropBottom, set: setCropBottom },
                { label: 'Left (pt)', val: cropLeft, set: setCropLeft },
              ].map((m) => (
                <div key={m.label}>
                  <label className="block text-xs text-zinc-300 mb-1">{m.label}</label>
                  <input
                    type="number"
                    min={0}
                    max={300}
                    value={m.val}
                    onChange={(e) => m.set(Math.max(0, Number(e.target.value) || 0))}
                    className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-white"
                  />
                </div>
              ))}
            </div>
            <select
              value={cropScope}
              onChange={(e) => setCropScope(e.target.value as 'all' | 'first')}
              className="rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-white"
            >
              <option value="all">Crop All Pages</option>
              <option value="first">Crop First Page Only</option>
            </select>
          </div>
        )}

        {tool.id === 'edit-pdf' && (
          <div className="space-y-3">
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() =>
                  setAnnotations((prev) => [
                    ...prev,
                    {
                      id: generateId('ann'),
                      kind: 'text',
                      pageIndex: 0,
                      xNorm: 0.12,
                      yNorm: 0.2,
                      text: 'Note',
                      fontSize: 14,
                      colorHex: '#0f172a',
                      opacity: 1,
                    },
                  ])
                }
                className="inline-flex items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-xs text-zinc-200"
              >
                <Plus className="h-3.5 w-3.5 text-indigo-400" />
                Add Text Annotation
              </button>
              <button
                type="button"
                onClick={() =>
                  setAnnotations((prev) => [
                    ...prev,
                    {
                      id: generateId('ann'),
                      kind: 'rect',
                      pageIndex: 0,
                      xNorm: 0.1,
                      yNorm: 0.3,
                      wNorm: 0.25,
                      hNorm: 0.04,
                      colorHex: '#facc15',
                      opacity: 0.35,
                    },
                  ])
                }
                className="inline-flex items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-xs text-zinc-200"
              >
                <Plus className="h-3.5 w-3.5 text-amber-400" />
                Add Highlight Box
              </button>
            </div>

            {annotations.map((ann) => (
              <div
                key={ann.id}
                className="flex flex-wrap items-center gap-2 rounded-xl border border-zinc-800 bg-zinc-950/80 p-2.5 text-xs"
              >
                <span className="rounded bg-zinc-900 px-2 py-0.5 uppercase text-indigo-300 font-semibold">
                  {ann.kind}
                </span>
                {ann.kind === 'text' && (
                  <input
                    type="text"
                    value={ann.text ?? ''}
                    onChange={(e) =>
                      setAnnotations((prev) =>
                        prev.map((a) => (a.id === ann.id ? { ...a, text: e.target.value } : a))
                      )
                    }
                    className="w-40 rounded-lg border border-zinc-800 bg-zinc-950 px-2 py-1 text-white"
                  />
                )}
                <label className="text-zinc-400">
                  Pg{' '}
                  <input
                    type="number"
                    min={1}
                    value={ann.pageIndex + 1}
                    onChange={(e) =>
                      setAnnotations((prev) =>
                        prev.map((a) =>
                          a.id === ann.id
                            ? { ...a, pageIndex: Math.max(0, (Number(e.target.value) || 1) - 1) }
                            : a
                        )
                      )
                    }
                    className="w-12 rounded-lg border border-zinc-800 bg-zinc-950 px-1.5 py-1 text-white"
                  />
                </label>
                <label className="text-zinc-400">
                  X%{' '}
                  <input
                    type="number"
                    min={0}
                    max={95}
                    value={Math.round(ann.xNorm * 100)}
                    onChange={(e) =>
                      setAnnotations((prev) =>
                        prev.map((a) =>
                          a.id === ann.id
                            ? { ...a, xNorm: Math.min(0.95, Math.max(0, Number(e.target.value) / 100)) }
                            : a
                        )
                      )
                    }
                    className="w-14 rounded-lg border border-zinc-800 bg-zinc-950 px-1.5 py-1 text-white"
                  />
                </label>
                <label className="text-zinc-400">
                  Y%{' '}
                  <input
                    type="number"
                    min={0}
                    max={95}
                    value={Math.round(ann.yNorm * 100)}
                    onChange={(e) =>
                      setAnnotations((prev) =>
                        prev.map((a) =>
                          a.id === ann.id
                            ? { ...a, yNorm: Math.min(0.95, Math.max(0, Number(e.target.value) / 100)) }
                            : a
                        )
                      )
                    }
                    className="w-14 rounded-lg border border-zinc-800 bg-zinc-950 px-1.5 py-1 text-white"
                  />
                </label>
                <input
                  type="color"
                  value={ann.colorHex}
                  onChange={(e) =>
                    setAnnotations((prev) =>
                      prev.map((a) => (a.id === ann.id ? { ...a, colorHex: e.target.value } : a))
                    )
                  }
                  className="h-7 w-9 rounded border border-zinc-800 bg-zinc-950"
                />
                <button
                  type="button"
                  onClick={() => setAnnotations((prev) => prev.filter((a) => a.id !== ann.id))}
                  className="ml-auto text-zinc-400 hover:text-rose-400"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}

        {error && (
          <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
            {error}
          </div>
        )}

        <button
          type="button"
          disabled={processing || !active}
          onClick={handleRun}
          className="inline-flex items-center gap-2 rounded-xl bg-zinc-100 px-5 py-2.5 text-xs font-semibold text-zinc-950 hover:bg-white disabled:opacity-40"
        >
          {processing ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Processing...
            </>
          ) : (
            <>
              <Play className="h-4 w-4" />
              Run {tool.name}
            </>
          )}
        </button>
      </div>

      {markdownPreview && (
        <div className="rounded-xl border border-zinc-800 bg-[#111114] p-5 space-y-2">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
              Generated Markdown
            </h3>
            <button
              type="button"
              onClick={() => void navigator.clipboard?.writeText(markdownPreview)}
              className="inline-flex items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1 text-xs text-zinc-200"
            >
              <Copy className="h-3 w-3" />
              Copy Markdown
            </button>
          </div>
          <pre className="max-h-72 overflow-y-auto whitespace-pre-wrap rounded-xl bg-zinc-950 p-3 text-xs text-zinc-300 border border-zinc-800">
            {markdownPreview}
          </pre>
        </div>
      )}

      <ResultsPanel artifacts={results} onReset={() => setResults([])} />
    </div>
  );
};
