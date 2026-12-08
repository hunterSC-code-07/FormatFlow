import React, { useEffect, useState } from 'react';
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

  const [crop, setCrop] = useState<CropRect>({ x: 0, y: 0, width: 100, height: 100 });
  const [selectedAspect, setSelectedAspect] = useState<number | null>(null);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [results, setResults] = useState<ProcessedArtifact[]>([]);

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

  const applyAspectPreset = (ratio: number | null) => {
    setSelectedAspect(ratio);
    if (!active?.width || !active?.height || ratio === null) return;

    const imgW = active.width;
    const imgH = active.height;
    let w = Math.round(imgW * 0.8);
    let h = Math.round(w / ratio);
    if (h > imgH * 0.85) {
      h = Math.round(imgH * 0.85);
      w = Math.round(h * ratio);
    }
    setCrop({
      x: Math.round((imgW - w) / 2),
      y: Math.round((imgH - h) / 2),
      width: Math.max(1, w),
      height: Math.max(1, h),
    });
  };

  const handleCrop = async () => {
    if (!active) return;
    setProcessing(true);
    setError(null);
    setResults([]);
    try {
      const data = await readFileAsUint8Array(active.file);
      const out = await cropImageBytes(data, active.name, active.type || 'image/jpeg', crop);
      setResults([out]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to crop image.');
    } finally {
      setProcessing(false);
    }
  };

  const imgW = active?.width ?? 1;
  const imgH = active?.height ?? 1;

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
        <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-white">{active.name}</h3>
              <p className="text-xs text-slate-400">
                Original: {imgW} × {imgH} px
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
                    ? 'border-indigo-500 bg-indigo-500/20 text-indigo-200'
                    : 'border-slate-700 bg-slate-950 text-slate-300 hover:bg-slate-800'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          <div className="flex justify-center rounded-xl bg-slate-950 p-4 border border-slate-800">
            <div className="relative inline-block max-w-full overflow-hidden">
              <img
                src={active.previewUrl}
                alt={active.name}
                className="max-h-96 max-w-full block select-none"
              />
              <div
                style={{
                  left: `${(crop.x / imgW) * 100}%`,
                  top: `${(crop.y / imgH) * 100}%`,
                  width: `${(crop.width / imgW) * 100}%`,
                  height: `${(crop.height / imgH) * 100}%`,
                }}
                className="pointer-events-none absolute border-2 border-indigo-400 bg-indigo-500/15 shadow-[0_0_0_9999px_rgba(2,6,23,0.6)]"
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-4">
            <div>
              <label className="block text-xs text-slate-400 mb-1">X (px)</label>
              <input
                type="number"
                min={0}
                max={Math.max(0, imgW - 1)}
                value={crop.x}
                onChange={(e) => setCrop({ ...crop, x: Math.max(0, Number(e.target.value) || 0) })}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-1.5 text-sm text-white"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Y (px)</label>
              <input
                type="number"
                min={0}
                max={Math.max(0, imgH - 1)}
                value={crop.y}
                onChange={(e) => setCrop({ ...crop, y: Math.max(0, Number(e.target.value) || 0) })}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-1.5 text-sm text-white"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Width (px)</label>
              <input
                type="number"
                min={1}
                max={imgW}
                value={crop.width}
                onChange={(e) =>
                  setCrop({ ...crop, width: Math.max(1, Number(e.target.value) || 1) })
                }
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-1.5 text-sm text-white"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Height (px)</label>
              <input
                type="number"
                min={1}
                max={imgH}
                value={crop.height}
                onChange={(e) =>
                  setCrop({ ...crop, height: Math.max(1, Number(e.target.value) || 1) })
                }
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-1.5 text-sm text-white"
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
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-6 py-3 text-sm font-semibold text-white hover:from-indigo-500 hover:to-violet-500"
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
