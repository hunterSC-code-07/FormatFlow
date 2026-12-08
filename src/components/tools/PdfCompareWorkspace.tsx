import React, { useState } from 'react';
import { GitCompare, Loader2 } from 'lucide-react';
import { renderPdfThumbnails } from '../../engines/pdfEngine';
import {
  computeTextLineDiff,
  DiffLine,
  extractPdfTextLinesPerPage,
} from '../../engines/pdfAdvancedEngine';
import { PdfPageThumbnail, ToolDefinition } from '../../types/tools';
import { readFileAsUint8Array } from '../../utils/fileHelpers';
import { DropZone } from '../DropZone';

interface PdfCompareWorkspaceProps {
  tool: ToolDefinition;
}

export const PdfCompareWorkspace: React.FC<PdfCompareWorkspaceProps> = ({ tool }) => {
  const [fileA, setFileA] = useState<{ name: string; data: Uint8Array } | null>(null);
  const [fileB, setFileB] = useState<{ name: string; data: Uint8Array } | null>(null);
  const [thumbsA, setThumbsA] = useState<PdfPageThumbnail[]>([]);
  const [thumbsB, setThumbsB] = useState<PdfPageThumbnail[]>([]);
  const [diffs, setDiffs] = useState<DiffLine[][]>([]);
  const [activePage, setActivePage] = useState(0);
  const [comparing, setComparing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSelectA = async (files: File[]) => {
    const f = files[0];
    if (!f) return;
    setFileA({ name: f.name, data: await readFileAsUint8Array(f) });
    setDiffs([]);
  };

  const handleSelectB = async (files: File[]) => {
    const f = files[0];
    if (!f) return;
    setFileB({ name: f.name, data: await readFileAsUint8Array(f) });
    setDiffs([]);
  };

  const handleCompare = async () => {
    if (!fileA || !fileB) {
      setError('Select both Original PDF (A) and Modified PDF (B).');
      return;
    }
    setComparing(true);
    setError(null);
    setActivePage(0);
    try {
      const [tA, tB, textA, textB] = await Promise.all([
        renderPdfThumbnails('cmpA', fileA.name, fileA.data, 0.7),
        renderPdfThumbnails('cmpB', fileB.name, fileB.data, 0.7),
        extractPdfTextLinesPerPage(fileA.data),
        extractPdfTextLinesPerPage(fileB.data),
      ]);
      setThumbsA(tA);
      setThumbsB(tB);

      const maxPages = Math.max(textA.length, textB.length);
      const pageDiffs: DiffLine[][] = [];
      for (let i = 0; i < maxPages; i++) {
        pageDiffs.push(computeTextLineDiff(textA[i] ?? '', textB[i] ?? ''));
      }
      setDiffs(pageDiffs);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'PDF comparison failed.');
    } finally {
      setComparing(false);
    }
  };

  const maxPages = Math.max(thumbsA.length, thumbsB.length, diffs.length);
  const activeDiff = diffs[activePage] ?? [];

  return (
    <div className="space-y-6">
      <div className="grid gap-4 md:grid-cols-2">
        <div className="space-y-2">
          <p className="text-xs font-semibold uppercase text-zinc-400">
            Document A (Original){fileA ? `: ${fileA.name}` : ''}
          </p>
          <DropZone
            accept=".pdf"
            multiple={false}
            enableCloudImport={false}
            label={fileA ? fileA.name : 'Drop Original PDF (A)'}
            onFilesSelected={handleSelectA}
          />
        </div>
        <div className="space-y-2">
          <p className="text-xs font-semibold uppercase text-zinc-400">
            Document B (Modified){fileB ? `: ${fileB.name}` : ''}
          </p>
          <DropZone
            accept=".pdf"
            multiple={false}
            enableCloudImport={false}
            label={fileB ? fileB.name : 'Drop Modified PDF (B)'}
            onFilesSelected={handleSelectB}
          />
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
          {error}
        </div>
      )}

      <div className="flex justify-center">
        <button
          type="button"
          disabled={comparing || !fileA || !fileB}
          onClick={handleCompare}
          className="inline-flex items-center gap-2 rounded-xl bg-zinc-100 px-5 py-2.5 text-xs font-semibold text-zinc-950 hover:bg-white disabled:opacity-40"
        >
          {comparing ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Comparing {tool.name}...
            </>
          ) : (
            <>
              <GitCompare className="h-4 w-4" />
              Compare PDFs Side-by-Side
            </>
          )}
        </button>
      </div>

      {maxPages > 0 && (
        <div className="rounded-xl border border-zinc-800 bg-[#111114] p-5 space-y-5">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-white">
              Page {activePage + 1} of {maxPages} Comparison
            </h3>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={activePage === 0}
                onClick={() => setActivePage((p) => p - 1)}
                className="rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-1 text-xs text-white disabled:opacity-30"
              >
                Prev Page
              </button>
              <button
                type="button"
                disabled={activePage >= maxPages - 1}
                onClick={() => setActivePage((p) => p + 1)}
                className="rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-1 text-xs text-white disabled:opacity-30"
              >
                Next Page
              </button>
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <div className="rounded-xl border border-zinc-800 bg-zinc-950 p-3 text-center">
              <p className="text-xs font-medium text-rose-300 mb-2">Original ({fileA?.name})</p>
              {thumbsA[activePage] ? (
                <img
                  src={thumbsA[activePage].dataUrl}
                  alt="Page A"
                  className="mx-auto max-h-80 object-contain rounded"
                />
              ) : (
                <p className="py-12 text-xs text-zinc-500">No page {activePage + 1} in A</p>
              )}
            </div>
            <div className="rounded-xl border border-zinc-800 bg-zinc-950 p-3 text-center">
              <p className="text-xs font-medium text-emerald-300 mb-2">Modified ({fileB?.name})</p>
              {thumbsB[activePage] ? (
                <img
                  src={thumbsB[activePage].dataUrl}
                  alt="Page B"
                  className="mx-auto max-h-80 object-contain rounded"
                />
              ) : (
                <p className="py-12 text-xs text-zinc-500">No page {activePage + 1} in B</p>
              )}
            </div>
          </div>

          <div className="space-y-1.5">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
              Text Differences (Page {activePage + 1})
            </h4>
            <div className="max-h-64 overflow-y-auto rounded-xl border border-zinc-800 bg-zinc-950 p-3 font-mono text-xs space-y-1">
              {activeDiff.length === 0 ? (
                <p className="text-zinc-500">No extractable text lines on this page.</p>
              ) : (
                activeDiff.map((line, i) => (
                  <div
                    key={i}
                    className={`rounded px-2 py-0.5 ${
                      line.type === 'added'
                        ? 'bg-emerald-500/15 text-emerald-300'
                        : line.type === 'removed'
                          ? 'bg-rose-500/15 text-rose-300'
                          : 'text-zinc-400'
                    }`}
                  >
                    {line.type === 'added' ? '+ ' : line.type === 'removed' ? '- ' : '  '}
                    {line.text}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
