import React, { useRef, useState } from 'react';
import { Loader2, ScanSearch, ShieldAlert, Trash2 } from 'lucide-react';
import { renderPdfThumbnails } from '../../engines/pdfEngine';
import {
  PdfRedactionBox,
  redactPdfRegions,
  scanPdfPiiMatches,
  SmartRedactCategory,
} from '../../engines/pdfAdvancedEngine';
import { PdfPageThumbnail, ProcessedArtifact, ToolDefinition } from '../../types/tools';
import { generateId, readFileAsUint8Array } from '../../utils/fileHelpers';
import { DropZone } from '../DropZone';
import { ResultsPanel } from '../ResultsPanel';

interface PdfRedactWorkspaceProps {
  tool: ToolDefinition;
}

const PII_CATEGORIES: Array<{ id: SmartRedactCategory; label: string }> = [
  { id: 'email', label: 'Emails' },
  { id: 'phone', label: 'Phone Numbers' },
  { id: 'ssn', label: 'SSNs' },
  { id: 'card', label: 'Credit Cards' },
  { id: 'ip', label: 'IP Addresses' },
];

export const PdfRedactWorkspace: React.FC<PdfRedactWorkspaceProps> = ({ tool }) => {
  const [pdfFile, setPdfFile] = useState<{ name: string; data: Uint8Array } | null>(null);
  const [thumbs, setThumbs] = useState<PdfPageThumbnail[]>([]);
  const [activePageIdx, setActivePageIdx] = useState(0);
  const [boxes, setBoxes] = useState<PdfRedactionBox[]>([]);
  const [draftBox, setDraftBox] = useState<PdfRedactionBox | null>(null);
  const [dragStart, setDragStart] = useState<{ x: number; y: number } | null>(null);
  const stageRef = useRef<HTMLDivElement>(null);

  const [selectedCats, setSelectedCats] = useState<SmartRedactCategory[]>(['email', 'phone', 'ssn']);
  const [customTerms, setCustomTerms] = useState('');
  const [flattenPermanent, setFlattenPermanent] = useState(true);
  const [loading, setLoading] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [results, setResults] = useState<ProcessedArtifact[]>([]);

  const handleFilesSelected = async (files: File[]) => {
    const f = files[0];
    if (!f) return;
    setLoading(true);
    setError(null);
    setResults([]);
    setBoxes([]);
    setActivePageIdx(0);
    try {
      const data = await readFileAsUint8Array(f);
      setPdfFile({ name: f.name, data });
      const rendered = await renderPdfThumbnails('redact', f.name, data, 1.15);
      setThumbs(rendered);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load PDF pages.');
    } finally {
      setLoading(false);
    }
  };

  const toNorm = (clientX: number, clientY: number) => {
    const el = stageRef.current;
    if (!el) return { x: 0, y: 0 };
    const rect = el.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(1, (clientX - rect.left) / rect.width)),
      y: Math.max(0, Math.min(1, (clientY - rect.top) / rect.height)),
    };
  };

  const handleSmartScan = async () => {
    if (!pdfFile) return;
    setProcessing(true);
    setError(null);
    try {
      const terms = customTerms
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const found = await scanPdfPiiMatches(pdfFile.data, selectedCats, terms);
      if (found.length === 0) {
        setError('Smart Redact found no matching PII patterns or custom terms.');
      } else {
        setBoxes((prev) => [...prev, ...found]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Smart Redact scan failed.');
    } finally {
      setProcessing(false);
    }
  };

  const handleApplyRedaction = async () => {
    if (!pdfFile) return;
    setProcessing(true);
    setError(null);
    setResults([]);
    try {
      const art = await redactPdfRegions(pdfFile.data, boxes, flattenPermanent, pdfFile.name);
      setResults([art]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Redaction failed.');
    } finally {
      setProcessing(false);
    }
  };

  const activeThumb = thumbs[activePageIdx];
  const pageBoxes = [
    ...boxes.filter((b) => b.pageIndex === activePageIdx),
    ...(draftBox && draftBox.pageIndex === activePageIdx ? [draftBox] : []),
  ];

  return (
    <div className="space-y-6">
      <DropZone
        accept=".pdf"
        multiple={false}
        label="Drop a PDF to redact manually or with Smart Redact"
        sublabel={tool.shortDescription}
        onFilesSelected={handleFilesSelected}
      />

      {loading && (
        <div className="flex items-center gap-2 rounded-xl border border-zinc-800 bg-[#111114] p-6 text-sm text-zinc-300">
          <Loader2 className="h-4 w-4 animate-spin text-indigo-400" />
          Rendering PDF pages locally for redaction...
        </div>
      )}

      {pdfFile && activeThumb && !loading && (
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="lg:col-span-5 space-y-4">
            {/* Smart Redact Controls */}
            <div className="rounded-xl border border-zinc-800 bg-[#111114] p-4 space-y-3">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-indigo-300">
                Smart Redact (Auto-Detect PII)
              </h3>
              <div className="flex flex-wrap gap-1.5">
                {PII_CATEGORIES.map((cat) => {
                  const active = selectedCats.includes(cat.id);
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() =>
                        setSelectedCats((prev) =>
                          active ? prev.filter((c) => c !== cat.id) : [...prev, cat.id]
                        )
                      }
                      className={`rounded-lg px-2.5 py-1 text-xs font-medium border ${
                        active
                          ? 'border-blue-500 bg-blue-500/15 text-blue-200'
                          : 'border-zinc-800 bg-zinc-950 text-zinc-400'
                      }`}
                    >
                      {cat.label}
                    </button>
                  );
                })}
              </div>
              <input
                type="text"
                value={customTerms}
                onChange={(e) => setCustomTerms(e.target.value)}
                placeholder="Custom keywords (comma-separated)"
                className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-white"
              />
              <button
                type="button"
                disabled={processing}
                onClick={handleSmartScan}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-indigo-500/40 bg-indigo-500/15 px-4 py-2 text-xs font-semibold text-indigo-200 hover:bg-indigo-500/25"
              >
                <ScanSearch className="h-4 w-4" />
                Scan &amp; Mark PII Matches
              </button>
            </div>

            <div className="rounded-xl border border-zinc-800 bg-[#111114] p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-white">
                  Redaction Boxes ({boxes.length} total)
                </span>
                <button
                  type="button"
                  disabled={boxes.length === 0}
                  onClick={() => setBoxes([])}
                  className="inline-flex items-center gap-1 text-xs text-rose-300 disabled:opacity-40"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Clear All
                </button>
              </div>

              <label className="flex items-center gap-2 text-xs text-zinc-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={flattenPermanent}
                  onChange={(e) => setFlattenPermanent(e.target.checked)}
                />
                Irreversible rasterize &amp; flatten (removes underlying text)
              </label>

              {error && (
                <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
                  {error}
                </div>
              )}

              <button
                type="button"
                disabled={processing || boxes.length === 0}
                onClick={handleApplyRedaction}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-rose-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-rose-500 disabled:opacity-40"
              >
                {processing ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Redacting PDF...
                  </>
                ) : (
                  <>
                    <ShieldAlert className="h-4 w-4" />
                    Apply {boxes.length} Redaction(s)
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Right: Interactive Redaction Canvas */}
          <div className="lg:col-span-7 rounded-xl border border-zinc-800 bg-[#111114] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs text-zinc-300">
                Click and drag black-out boxes on Page {activePageIdx + 1} of {thumbs.length}
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={activePageIdx === 0}
                  onClick={() => setActivePageIdx((p) => p - 1)}
                  className="rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1 text-xs text-white disabled:opacity-30"
                >
                  Prev
                </button>
                <button
                  type="button"
                  disabled={activePageIdx >= thumbs.length - 1}
                  onClick={() => setActivePageIdx((p) => p + 1)}
                  className="rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1 text-xs text-white disabled:opacity-30"
                >
                  Next
                </button>
              </div>
            </div>

            <div className="flex justify-center rounded-xl bg-zinc-950 p-3 border border-zinc-800">
              <div
                ref={stageRef}
                onPointerDown={(e) => {
                  e.currentTarget.setPointerCapture(e.pointerId);
                  const pt = toNorm(e.clientX, e.clientY);
                  setDragStart(pt);
                  setDraftBox({
                    id: 'draft',
                    pageIndex: activePageIdx,
                    xNorm: pt.x,
                    yNorm: pt.y,
                    wNorm: 0,
                    hNorm: 0,
                  });
                }}
                onPointerMove={(e) => {
                  if (!dragStart) return;
                  const pt = toNorm(e.clientX, e.clientY);
                  setDraftBox({
                    id: 'draft',
                    pageIndex: activePageIdx,
                    xNorm: Math.min(dragStart.x, pt.x),
                    yNorm: Math.min(dragStart.y, pt.y),
                    wNorm: Math.abs(pt.x - dragStart.x),
                    hNorm: Math.abs(pt.y - dragStart.y),
                  });
                }}
                onPointerUp={() => {
                  if (draftBox && draftBox.wNorm > 0.01 && draftBox.hNorm > 0.01) {
                    setBoxes((prev) => [
                      ...prev,
                      { ...draftBox, id: generateId('red'), label: 'Manual' },
                    ]);
                  }
                  setDragStart(null);
                  setDraftBox(null);
                }}
                className="relative inline-block cursor-crosshair touch-none select-none"
              >
                <img
                  src={activeThumb.dataUrl}
                  alt={`Page ${activePageIdx + 1}`}
                  draggable={false}
                  className="max-h-[480px] max-w-full block rounded"
                />
                {pageBoxes.map((b) => (
                  <div
                    key={b.id}
                    style={{
                      left: `${b.xNorm * 100}%`,
                      top: `${b.yNorm * 100}%`,
                      width: `${b.wNorm * 100}%`,
                      height: `${b.hNorm * 100}%`,
                    }}
                    className="pointer-events-none absolute bg-black/85 border border-rose-500"
                  />
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      <ResultsPanel artifacts={results} onReset={() => setResults([])} />
    </div>
  );
};
