import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Loader2,
  Play,
  RotateCw,
  Trash2,
} from 'lucide-react';
import {
  extractPdfPages,
  organizePdfPages,
  removePdfPages,
  renderPdfThumbnails,
} from '../../engines/pdfEngine';
import { PdfPageThumbnail, ProcessedArtifact, ToolDefinition } from '../../types/tools';
import { generateId, readFileAsUint8Array, reorderArray } from '../../utils/fileHelpers';
import { DropZone } from '../DropZone';
import { ResultsPanel } from '../ResultsPanel';

interface SourcePdfEntry {
  id: string;
  name: string;
  data: Uint8Array;
}

interface PdfPageGridWorkspaceProps {
  tool: ToolDefinition;
}

export const PdfPageGridWorkspace: React.FC<PdfPageGridWorkspaceProps> = ({ tool }) => {
  const [sources, setSources] = useState<SourcePdfEntry[]>([]);
  const [pages, setPages] = useState<PdfPageThumbnail[]>([]);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [extractMode, setExtractMode] = useState<'single' | 'zip'>('single');
  const [loadingThumbs, setLoadingThumbs] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [results, setResults] = useState<ProcessedArtifact[]>([]);

  const isOrganize = tool.id === 'organize-pdf';
  const isRemove = tool.id === 'remove-pages';
  const isExtract = tool.id === 'extract-pages';

  const handleFilesSelected = async (files: File[]) => {
    setError(null);
    setResults([]);
    setLoadingThumbs(true);

    try {
      const targetFiles = isOrganize ? files : [files[0]];
      const newSources: SourcePdfEntry[] = [];
      const newThumbs: PdfPageThumbnail[] = [];

      for (const file of targetFiles) {
        const id = generateId('srcpdf');
        const data = await readFileAsUint8Array(file);
        newSources.push({ id, name: file.name, data });
        const thumbs = await renderPdfThumbnails(id, file.name, data, 0.36);
        newThumbs.push(...thumbs);
      }

      if (isOrganize) {
        setSources((prev) => [...prev, ...newSources]);
        setPages((prev) => [...prev, ...newThumbs]);
      } else {
        setSources(newSources);
        setPages(newThumbs);
        setSelectedIds(new Set());
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to render PDF page thumbnails.');
    } finally {
      setLoadingThumbs(false);
    }
  };

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const rotateThumb = (id: string) => {
    setPages((prev) =>
      prev.map((p) => (p.id === id ? { ...p, rotation: (p.rotation + 90) % 360 } : p))
    );
  };

  const deleteThumb = (id: string) => {
    setPages((prev) => prev.filter((p) => p.id !== id));
  };

  const moveThumb = (idx: number, delta: number) => {
    const target = idx + delta;
    if (target < 0 || target >= pages.length) return;
    setPages((prev) => reorderArray(prev, idx, target));
  };

  const handleApply = async () => {
    if (sources.length === 0 || pages.length === 0) return;
    setProcessing(true);
    setError(null);
    setResults([]);

    try {
      if (isRemove) {
        const toRemove = pages
          .filter((p) => selectedIds.has(p.id))
          .map((p) => p.sourcePageIndex);
        if (toRemove.length === 0) {
          throw new Error('Click at least one page thumbnail to mark it for removal.');
        }
        const art = await removePdfPages(
          sources[0].data,
          toRemove,
          sources[0].name.replace(/\.pdf$/i, '_removed.pdf')
        );
        setResults([art]);
      } else if (isExtract) {
        const toExtract = pages
          .filter((p) => selectedIds.has(p.id))
          .map((p) => p.sourcePageIndex);
        const art = await extractPdfPages(
          sources[0].data,
          toExtract,
          sources[0].name,
          extractMode
        );
        setResults([art]);
      } else {
        const art = await organizePdfPages(
          sources,
          pages.map((p) => ({
            sourceFileId: p.sourceFileId,
            sourcePageIndex: p.sourcePageIndex,
            rotation: p.rotation,
          })),
          sources[0].name.replace(/\.pdf$/i, '_organized.pdf')
        );
        setResults([art]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Operation failed.');
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div className="space-y-6">
      <DropZone
        accept=".pdf"
        multiple={isOrganize}
        label={
          isOrganize
            ? 'Drop one or more PDFs to organize pages'
            : 'Drop a PDF file to view page thumbnails'
        }
        sublabel={tool.shortDescription}
        onFilesSelected={handleFilesSelected}
      />

      {loadingThumbs && (
        <div className="flex items-center justify-center gap-3 rounded-2xl border border-slate-800 bg-slate-900/60 p-8 text-slate-300">
          <Loader2 className="h-5 w-5 animate-spin text-indigo-400" />
          <span>Rendering PDF page thumbnails locally...</span>
        </div>
      )}

      {pages.length > 0 && !loadingThumbs && (
        <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-white">
                {isOrganize && `Organize ${pages.length} Pages (Reorder, Rotate, or Delete)`}
                {isRemove && `Select Pages to Remove (${selectedIds.size} selected)`}
                {isExtract && `Select Pages to Extract (${selectedIds.size} selected)`}
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                {isOrganize
                  ? 'Use the controls on each thumbnail card to reorder, rotate, or delete pages.'
                  : 'Click page thumbnails below to toggle selection.'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {!isOrganize && (
                <>
                  <button
                    type="button"
                    onClick={() => setSelectedIds(new Set(pages.map((p) => p.id)))}
                    className="rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs text-slate-200 hover:bg-slate-700"
                  >
                    Select All
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedIds(new Set())}
                    className="rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs text-slate-200 hover:bg-slate-700"
                  >
                    Clear Selection
                  </button>
                </>
              )}

              {isExtract && (
                <select
                  value={extractMode}
                  onChange={(e) => setExtractMode(e.target.value as 'single' | 'zip')}
                  className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-white"
                >
                  <option value="single">Save as Single PDF</option>
                  <option value="zip">Save as ZIP of Individual PDFs</option>
                </select>
              )}

              <button
                type="button"
                onClick={() => {
                  setSources([]);
                  setPages([]);
                  setSelectedIds(new Set());
                  setResults([]);
                }}
                className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-1.5 text-xs text-rose-300 hover:bg-rose-500/20"
              >
                Reset
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
            {pages.map((page, idx) => {
              const selected = selectedIds.has(page.id);
              const borderClass = isOrganize
                ? 'border-slate-700 bg-slate-950'
                : selected
                  ? isRemove
                    ? 'border-rose-500 bg-rose-950/30 ring-2 ring-rose-500/40'
                    : 'border-indigo-500 bg-indigo-950/30 ring-2 ring-indigo-500/40'
                  : 'border-slate-800 bg-slate-950 hover:border-slate-600';

              return (
                <div
                  key={page.id}
                  onClick={() => {
                    if (!isOrganize) toggleSelect(page.id);
                  }}
                  className={`group relative flex flex-col items-center rounded-xl border p-2.5 transition-all ${
                    !isOrganize ? 'cursor-pointer' : ''
                  } ${borderClass}`}
                >
                  {!isOrganize && selected && (
                    <div
                      className={`absolute right-2 top-2 z-10 flex h-6 w-6 items-center justify-center rounded-full text-white shadow ${
                        isRemove ? 'bg-rose-600' : 'bg-indigo-600'
                      }`}
                    >
                      {isRemove ? <Trash2 className="h-3.5 w-3.5" /> : <Check className="h-3.5 w-3.5" />}
                    </div>
                  )}

                  <div className="flex h-40 w-full items-center justify-center overflow-hidden rounded-lg bg-slate-900/80 p-1">
                    <img
                      src={page.dataUrl}
                      alt={`Page ${page.sourcePageIndex + 1}`}
                      style={{ transform: `rotate(${page.rotation}deg)` }}
                      className="max-h-full max-w-full object-contain transition-transform duration-200"
                    />
                  </div>

                  <div className="mt-2 flex w-full items-center justify-between text-xs text-slate-400">
                    <span className="font-medium text-slate-200">Page {page.sourcePageIndex + 1}</span>
                    {isOrganize && <span className="text-[11px]">#{idx + 1}</span>}
                  </div>

                  {isOrganize && (
                    <div className="mt-2 flex w-full items-center justify-between gap-1 border-t border-slate-800 pt-2">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => moveThumb(idx, -1)}
                        title="Move Left"
                        className="rounded-md p-1 text-slate-400 hover:bg-slate-800 hover:text-white disabled:opacity-30"
                      >
                        <ArrowLeft className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => rotateThumb(page.id)}
                        title="Rotate 90°"
                        className="rounded-md p-1 text-slate-400 hover:bg-slate-800 hover:text-indigo-300"
                      >
                        <RotateCw className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={pages.length <= 1}
                        onClick={() => deleteThumb(page.id)}
                        title="Remove Page"
                        className="rounded-md p-1 text-slate-400 hover:bg-rose-500/20 hover:text-rose-300 disabled:opacity-30"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === pages.length - 1}
                        onClick={() => moveThumb(idx, 1)}
                        title="Move Right"
                        className="rounded-md p-1 text-slate-400 hover:bg-slate-800 hover:text-white disabled:opacity-30"
                      >
                        <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {error && (
            <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
              {error}
            </div>
          )}

          <button
            type="button"
            disabled={processing}
            onClick={handleApply}
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-6 py-3 text-sm font-semibold text-white hover:from-indigo-500 hover:to-violet-500 disabled:opacity-40"
          >
            {processing ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Building PDF...
              </>
            ) : (
              <>
                <Play className="h-4 w-4" />
                {isOrganize && 'Save Organized PDF'}
                {isRemove && `Remove ${selectedIds.size} Selected Page(s)`}
                {isExtract && `Extract ${selectedIds.size} Selected Page(s)`}
              </>
            )}
          </button>
        </div>
      )}

      <ResultsPanel artifacts={results} onReset={() => setResults([])} />
    </div>
  );
};
