import React, { useRef, useState } from 'react';
import { EyeOff, Loader2, Undo2 } from 'lucide-react';
import { blurImageRegionsBytes, BlurRegion } from '../../engines/imageEngine';
import { useFileQueue } from '../../hooks/useFileQueue';
import { ProcessedArtifact, ToolDefinition } from '../../types/tools';
import { readFileAsUint8Array } from '../../utils/fileHelpers';
import { DropZone } from '../DropZone';
import { ResultsPanel } from '../ResultsPanel';

interface ImageBlurWorkspaceProps {
  tool: ToolDefinition;
}

export const ImageBlurWorkspace: React.FC<ImageBlurWorkspaceProps> = ({ tool }) => {
  const { items, addFiles, clearAll } = useFileQueue(false);
  const active = items[0];

  const containerRef = useRef<HTMLDivElement>(null);
  const [regions, setRegions] = useState<BlurRegion[]>([]);
  const [draft, setDraft] = useState<BlurRegion | null>(null);
  const [dragStart, setDragStart] = useState<{ x: number; y: number } | null>(null);
  const [blurStrength, setBlurStrength] = useState(20);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [results, setResults] = useState<ProcessedArtifact[]>([]);

  const imgW = active?.width ?? 1;
  const imgH = active?.height ?? 1;

  const toImageCoords = (clientX: number, clientY: number) => {
    const el = containerRef.current;
    if (!el) return { x: 0, y: 0 };
    const rect = el.getBoundingClientRect();
    const rx = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    const ry = Math.max(0, Math.min(1, (clientY - rect.top) / rect.height));
    return { x: Math.round(rx * imgW), y: Math.round(ry * imgH) };
  };

  const handlePointerDown = (e: React.PointerEvent) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = toImageCoords(e.clientX, e.clientY);
    setDragStart(pt);
    setDraft({ x: pt.x, y: pt.y, width: 0, height: 0 });
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!dragStart) return;
    const pt = toImageCoords(e.clientX, e.clientY);
    setDraft({
      x: Math.min(dragStart.x, pt.x),
      y: Math.min(dragStart.y, pt.y),
      width: Math.abs(pt.x - dragStart.x),
      height: Math.abs(pt.y - dragStart.y),
    });
  };

  const handlePointerUp = () => {
    if (draft && draft.width >= 6 && draft.height >= 6) {
      setRegions((prev) => [...prev, draft]);
    }
    setDragStart(null);
    setDraft(null);
  };

  const handleApply = async () => {
    if (!active) return;
    setProcessing(true);
    setError(null);
    setResults([]);
    try {
      const data = await readFileAsUint8Array(active.file);
      const out = await blurImageRegionsBytes(
        data,
        active.name,
        active.type || 'image/jpeg',
        regions,
        blurStrength
      );
      setResults([out]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to blur image regions.');
    } finally {
      setProcessing(false);
    }
  };

  const allBoxes = draft ? [...regions, draft] : regions;

  return (
    <div className="space-y-6">
      <DropZone
        accept={tool.acceptedExtensions.join(',')}
        multiple={false}
        label="Drop an image to blur faces or sensitive regions"
        sublabel={tool.shortDescription}
        onFilesSelected={(files) => {
          setRegions([]);
          setResults([]);
          setError(null);
          addFiles(files);
        }}
      />

      {active && active.previewUrl && (
        <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-white">
                Click and drag rectangles over faces or sensitive areas ({regions.length} marked)
              </h3>
              <p className="text-xs text-slate-400">
                Original resolution: {imgW} × {imgH} px
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={regions.length === 0}
                onClick={() => setRegions((prev) => prev.slice(0, -1))}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs text-slate-200 hover:bg-slate-700 disabled:opacity-40"
              >
                <Undo2 className="h-3.5 w-3.5" />
                Undo
              </button>
              <button
                type="button"
                onClick={() => {
                  clearAll();
                  setRegions([]);
                  setResults([]);
                }}
                className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-1.5 text-xs text-rose-300"
              >
                Reset
              </button>
            </div>
          </div>

          <div className="flex justify-center rounded-xl bg-slate-950 p-4 border border-slate-800">
            <div
              ref={containerRef}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              className="relative inline-block cursor-crosshair touch-none select-none"
            >
              <img
                src={active.previewUrl}
                alt={active.name}
                draggable={false}
                className="max-h-96 max-w-full block"
              />
              {allBoxes.map((box, idx) => (
                <div
                  key={idx}
                  style={{
                    left: `${(box.x / imgW) * 100}%`,
                    top: `${(box.y / imgH) * 100}%`,
                    width: `${(box.width / imgW) * 100}%`,
                    height: `${(box.height / imgH) * 100}%`,
                  }}
                  className="pointer-events-none absolute border-2 border-amber-400 bg-amber-400/20 backdrop-blur-md"
                />
              ))}
            </div>
          </div>

          <div className="max-w-xs">
            <label className="block text-xs font-medium text-slate-300 mb-1">
              Blur Intensity ({blurStrength}px)
            </label>
            <input
              type="range"
              min={6}
              max={48}
              step={2}
              value={blurStrength}
              onChange={(e) => setBlurStrength(Number(e.target.value))}
              className="w-full accent-indigo-500"
            />
          </div>

          {error && (
            <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
              {error}
            </div>
          )}

          <button
            type="button"
            disabled={processing || regions.length === 0}
            onClick={handleApply}
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-6 py-3 text-sm font-semibold text-white hover:from-indigo-500 hover:to-violet-500 disabled:opacity-40"
          >
            {processing ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Applying Blur...
              </>
            ) : (
              <>
                <EyeOff className="h-4 w-4" />
                Apply Privacy Blur
              </>
            )}
          </button>
        </div>
      )}

      <ResultsPanel artifacts={results} onReset={() => setResults([])} />
    </div>
  );
};
