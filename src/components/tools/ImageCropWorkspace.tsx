import React, { useEffect, useRef, useState } from 'react';
import { Crop, Loader2 } from 'lucide-react';
import { cropImageBytes, CropRect } from '../../engines/imageEngine';
import { useFileQueue } from '../../hooks/useFileQueue';
import { ProcessedArtifact, ToolDefinition } from '../../types/tools';
import { readFileAsUint8Array } from '../../utils/fileHelpers';
import { DropZone } from '../DropZone';
import { ResultsPanel } from '../ResultsPanel';

interface ImageCropWorkspaceProps {
  tool: ToolDefinition;
}

const ASPECT_PRESETS: Array<{ label: string; ratio: number | null }> = [
  { label: 'Free', ratio: null },
  { label: '1:1', ratio: 1 },
  { label: '3:2', ratio: 3 / 2 },
  { label: '4:3', ratio: 4 / 3 },
  { label: '5:4', ratio: 5 / 4 },
  { label: '4:5', ratio: 4 / 5 },
  { label: '3:4', ratio: 3 / 4 },
  { label: '2:3', ratio: 2 / 3 },
];

export const ImageCropWorkspace: React.FC<ImageCropWorkspaceProps> = ({ tool }) => {
  const { items, addFiles, clearAll } = useFileQueue(false);
  const active = items[0];

  const stageRef = useRef<HTMLDivElement>(null);
  const [crop, setCrop] = useState<CropRect>({ x: 0, y: 0, width: 100, height: 100 });
  const [dragOrigin, setDragOrigin] = useState<{ x: number; y: number } | null>(null);
  const [selectedAspect, setSelectedAspect] = useState<number | null>(null);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [results, setResults] = useState<ProcessedArtifact[]>([]);

  const imgW = active?.width ?? 1;
  const imgH = active?.height ?? 1;

  useEffect(() => {
    if (active?.width && active?.height) {
      const marginX = Math.round(active.width * 0.1);
      const marginY = Math.round(active.height * 0.1);
      setCrop({
        x: marginX,
        y: marginY,
        width: Math.max(10, active.width - marginX * 2),
        height: Math.max(10, active.height - marginY * 2),
      });
    }
  }, [active?.id, active?.width, active?.height]);

  const toPixelCoords = (clientX: number, clientY: number) => {
    const el = stageRef.current;
    if (!el) return { x: 0, y: 0 };
    const rect = el.getBoundingClientRect();
    const rx = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    const ry = Math.max(0, Math.min(1, (clientY - rect.top) / rect.height));
    return { x: Math.round(rx * imgW), y: Math.round(ry * imgH) };
  };

  const clampCrop = (next: CropRect): CropRect => {
    const x = Math.max(0, Math.min(next.x, imgW - 1));
    const y = Math.max(0, Math.min(next.y, imgH - 1));
    const width = Math.max(1, Math.min(next.width, imgW - x));
    const height = Math.max(1, Math.min(next.height, imgH - y));
    return { x, y, width, height };
  };

  const applyAspectPreset = (ratio: number | null) => {
    setSelectedAspect(ratio);
    if (!active?.width || !active?.height || ratio === null) return;

    let w = Math.round(imgW * 0.8);
    let h = Math.round(w / ratio);
    if (h > imgH * 0.85) {
      h = Math.round(imgH * 0.85);
      w = Math.round(h * ratio);
    }
    setCrop(
      clampCrop({
        x: Math.round((imgW - w) / 2),
        y: Math.round((imgH - h) / 2),
        width: w,
        height: h,
      })
    );
  };

  const handleCrop = async () => {
    if (!active) return;
    setProcessing(true);
    setError(null);
    setResults([]);
    try {
      const data = await readFileAsUint8Array(active.file);
      const out = await cropImageBytes(
        data,
        active.name,
        active.type || 'image/jpeg',
        clampCrop(crop)
      );
      setResults([out]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to crop image.');
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div className="space-y-6">
      <DropZone
        accept={tool.acceptedExtensions.join(',')}
        multiple={false}
        label="Drop an image to crop"
        sublabel={tool.shortDescription}
        onFilesSelected={(files) => {
          setResults([]);
          setError(null);
          addFiles(files);
        }}
      />

      {active && active.previewUrl && (
        <div className="rounded-xl border border-zinc-800 bg-[#111114] p-5 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-white">{active.name}</h3>
              <p className="text-xs text-zinc-400">
                Original: {imgW} × {imgH} px · Click and drag on the image to select crop area
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                clearAll();
                setResults([]);
              }}
              className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-1.5 text-xs text-rose-300"
            >
              Change Image
            </button>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {ASPECT_PRESETS.map((p) => (
              <button
                key={p.label}
                type="button"
                onClick={() => applyAspectPreset(p.ratio)}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium border ${
                  selectedAspect === p.ratio
                    ? 'border-blue-500 bg-blue-500/15 text-blue-200'
                    : 'border-zinc-800 bg-zinc-950 text-zinc-300 hover:bg-zinc-900'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          <div className="flex justify-center rounded-xl bg-zinc-950 p-4 border border-zinc-800">
            <div
              ref={stageRef}
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                const pt = toPixelCoords(e.clientX, e.clientY);
                setDragOrigin(pt);
              }}
              onPointerMove={(e) => {
                if (!dragOrigin) return;
                const pt = toPixelCoords(e.clientX, e.clientY);
                let x = Math.min(dragOrigin.x, pt.x);
                let y = Math.min(dragOrigin.y, pt.y);
                let w = Math.max(8, Math.abs(pt.x - dragOrigin.x));
                let h = Math.max(8, Math.abs(pt.y - dragOrigin.y));
                if (selectedAspect) {
                  h = Math.max(8, Math.round(w / selectedAspect));
                  if (y + h > imgH) {
                    h = imgH - y;
                    w = Math.round(h * selectedAspect);
                  }
                }
                setCrop(clampCrop({ x, y, width: w, height: h }));
              }}
              onPointerUp={() => setDragOrigin(null)}
              className="relative inline-block max-w-full overflow-hidden cursor-crosshair touch-none select-none"
            >
              <img
                src={active.previewUrl}
                alt={active.name}
                draggable={false}
                className="max-h-96 max-w-full block"
              />
              <div
                style={{
                  left: `${(crop.x / imgW) * 100}%`,
                  top: `${(crop.y / imgH) * 100}%`,
                  width: `${(crop.width / imgW) * 100}%`,
                  height: `${(crop.height / imgH) * 100}%`,
                }}
                className="pointer-events-none absolute border-2 border-blue-400 bg-blue-500/10 shadow-[0_0_0_9999px_rgba(9,9,11,0.65)]"
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-4">
            <div>
              <label className="block text-xs text-zinc-400 mb-1">X (px)</label>
              <input
                type="number"
                min={0}
                max={Math.max(0, imgW - 1)}
                value={crop.x}
                onChange={(e) =>
                  setCrop(clampCrop({ ...crop, x: Number(e.target.value) || 0 }))
                }
                className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-1.5 text-sm text-white"
              />
            </div>
            <div>
              <label className="block text-xs text-zinc-400 mb-1">Y (px)</label>
              <input
                type="number"
                min={0}
                max={Math.max(0, imgH - 1)}
                value={crop.y}
                onChange={(e) =>
                  setCrop(clampCrop({ ...crop, y: Number(e.target.value) || 0 }))
                }
                className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-1.5 text-sm text-white"
              />
            </div>
            <div>
              <label className="block text-xs text-zinc-400 mb-1">Width (px)</label>
              <input
                type="number"
                min={1}
                max={imgW}
                value={crop.width}
                onChange={(e) =>
                  setCrop(clampCrop({ ...crop, width: Number(e.target.value) || 1 }))
                }
                className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-1.5 text-sm text-white"
              />
            </div>
            <div>
              <label className="block text-xs text-zinc-400 mb-1">Height (px)</label>
              <input
                type="number"
                min={1}
                max={imgH}
                value={crop.height}
                onChange={(e) =>
                  setCrop(clampCrop({ ...crop, height: Number(e.target.value) || 1 }))
                }
                className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-1.5 text-sm text-white"
              />
            </div>
          </div>

          {error && (
            <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
              {error}
            </div>
          )}

          <button
            type="button"
            disabled={processing}
            onClick={handleCrop}
            className="inline-flex items-center gap-2 rounded-xl bg-zinc-100 px-5 py-2.5 text-xs font-semibold text-zinc-950 hover:bg-white"
          >
            {processing ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Cropping...
              </>
            ) : (
              <>
                <Crop className="h-4 w-4" />
                Crop Image ({crop.width} × {crop.height})
              </>
            )}
          </button>
        </div>
      )}

      <ResultsPanel artifacts={results} onReset={() => setResults([])} />
    </div>
  );
};
