import React, { useState } from 'react';
import { Loader2, Play } from 'lucide-react';
import {
  compressImageBytes,
  CompressImageOptions,
  convertImageBytes,
  resizeImageBytes,
  rotateImageBytes,
  RotateImageOptions,
  WatermarkGridPosition,
  watermarkImageBytes,
} from '../../engines/imageEngine';
import { useFileQueue } from '../../hooks/useFileQueue';
import { ProcessedArtifact, ToolDefinition } from '../../types/tools';
import { readFileAsUint8Array } from '../../utils/fileHelpers';
import { DropZone } from '../DropZone';
import { FileQueueList } from '../FileQueueList';
import { ResultsPanel } from '../ResultsPanel';
import { getLocalCorporatePresets } from '../../services/gatewayClient';

interface ImageBatchToolWorkspaceProps {
  tool: ToolDefinition;
}

const GRID_POSITIONS: { id: WatermarkGridPosition; label: string }[] = [
  { id: 'top-left', label: 'TL' },
  { id: 'top-center', label: 'TC' },
  { id: 'top-right', label: 'TR' },
  { id: 'middle-left', label: 'ML' },
  { id: 'center', label: 'C' },
  { id: 'middle-right', label: 'MR' },
  { id: 'bottom-left', label: 'BL' },
  { id: 'bottom-center', label: 'BC' },
  { id: 'bottom-right', label: 'BR' },
];

export const ImageBatchToolWorkspace: React.FC<ImageBatchToolWorkspaceProps> = ({ tool }) => {
  const { items, addFiles, removeItem, clearAll, sortItems } = useFileQueue(tool.multiple);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [results, setResults] = useState<ProcessedArtifact[]>([]);

  // Compress
  const [compressQuality, setCompressQuality] = useState(0.7);
  const [compressMaxDim, setCompressMaxDim] = useState<string>('');
  const [compressFormat, setCompressFormat] =
    useState<CompressImageOptions['outputFormat']>('auto');

  // Resize
  const [resizeMode, setResizeMode] = useState<'pixels' | 'percentage'>('percentage');
  const [resizePct, setResizePct] = useState(50);
  const [resizeWidth, setResizeWidth] = useState<string>('1200');
  const [resizeHeight, setResizeHeight] = useState<string>('');
  const [maintainAspect, setMaintainAspect] = useState(true);
  const [doNotEnlarge, setDoNotEnlarge] = useState(true);

  // Rotate
  const [rotateDeg, setRotateDeg] = useState<0 | 90 | 180 | 270>(90);
  const [flipH, setFlipH] = useState(false);
  const [flipV, setFlipV] = useState(false);
  const [orientationFilter, setOrientationFilter] =
    useState<RotateImageOptions['orientationFilter']>('all');

  // Watermark
  const [wmText, setWmText] = useState('FormatFlow');
  const [wmFontSize, setWmFontSize] = useState(36);
  const [wmOpacity, setWmOpacity] = useState(0.5);
  const [wmColor, setWmColor] = useState('#ffffff');
  const [wmPos, setWmPos] = useState<WatermarkGridPosition>('bottom-right');

  // Convert
  const [convertTarget, setConvertTarget] = useState<'image/jpeg' | 'image/png' | 'image/webp'>(
    tool.id === 'convert-to-jpg' ? 'image/jpeg' : 'image/png'
  );
  const [convertQuality, setConvertQuality] = useState(0.92);
  const [convertBg, setConvertBg] = useState('#ffffff');

  const handleRun = async () => {
    if (items.length === 0) {
      setError('Add at least one image first.');
      return;
    }
    setProcessing(true);
    setError(null);
    setResults([]);

    try {
      const out: ProcessedArtifact[] = [];
      for (const item of items) {
        const data = await readFileAsUint8Array(item.file);
        const mime = item.type || 'image/jpeg';

        if (tool.id === 'compress-image') {
          out.push(
            await compressImageBytes(data, item.name, mime, {
              quality: compressQuality,
              maxWidthOrHeight: compressMaxDim ? Number(compressMaxDim) : undefined,
              outputFormat: compressFormat,
            })
          );
        } else if (tool.id === 'resize-image') {
          out.push(
            await resizeImageBytes(data, item.name, mime, {
              mode: resizeMode,
              percentage: resizePct,
              width: resizeWidth ? Number(resizeWidth) : undefined,
              height: resizeHeight ? Number(resizeHeight) : undefined,
              maintainAspectRatio: maintainAspect,
              doNotEnlarge,
            })
          );
        } else if (tool.id === 'rotate-image') {
          out.push(
            await rotateImageBytes(data, item.name, mime, {
              degrees: rotateDeg,
              flipHorizontal: flipH,
              flipVertical: flipV,
              orientationFilter,
            })
          );
        } else if (tool.id === 'watermark-image') {
          out.push(
            await watermarkImageBytes(data, item.name, mime, {
              text: wmText,
              fontSize: wmFontSize,
              opacity: wmOpacity,
              colorHex: wmColor,
              position: wmPos,
              margin: 24,
            })
          );
        } else if (tool.id === 'convert-to-jpg' || tool.id === 'convert-from-jpg') {
          out.push(
            await convertImageBytes(data, item.name, mime, {
              targetFormat: tool.id === 'convert-to-jpg' ? 'image/jpeg' : convertTarget,
              quality: convertQuality,
              backgroundHex: convertBg,
            })
          );
        }
      }
      setResults(out);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Image processing failed.');
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div className="space-y-6">
      <DropZone
        accept={tool.acceptedExtensions.join(',')}
        multiple={tool.multiple}
        label={`Drop ${tool.acceptedExtensions.join(' / ').toUpperCase()} images here`}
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
        onSort={sortItems}
        onRemove={removeItem}
        onClearAll={() => {
          clearAll();
          setResults([]);
        }}
      />

      <div className="rounded-xl border border-zinc-800 bg-[#111114] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold uppercase tracking-wider text-zinc-400">
            {tool.name} Settings
          </h3>
          {(tool.id === 'watermark-image' || tool.id === 'resize-image') && (
            <button
              type="button"
              onClick={() => {
                const p = getLocalCorporatePresets();
                if (tool.id === 'watermark-image') {
                  setWmText(p.watermark_text);
                  setWmColor(p.watermark_color);
                  setWmOpacity(p.watermark_opacity);
                } else {
                  setResizeMode('pixels');
                  setResizeWidth(String(p.standard_resize_width));
                  setResizeHeight('');
                }
              }}
              className="rounded-md border border-zinc-800 bg-zinc-950 px-2.5 py-1 text-[11px] font-medium text-zinc-300 hover:border-zinc-700 hover:text-white"
            >
              Apply Corporate Preset
            </button>
          )}
        </div>

        {tool.id === 'compress-image' && (
          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1">
                Quality ({Math.round(compressQuality * 100)}%)
              </label>
              <input
                type="range"
                min={0.15}
                max={1}
                step={0.05}
                value={compressQuality}
                onChange={(e) => setCompressQuality(Number(e.target.value))}
                className="w-full accent-blue-500"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1">
                Max Width/Height (px, optional)
              </label>
              <input
                type="number"
                placeholder="Keep original"
                value={compressMaxDim}
                onChange={(e) => setCompressMaxDim(e.target.value)}
                className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1">Output Format</label>
              <select
                value={compressFormat}
                onChange={(e) =>
                  setCompressFormat(e.target.value as CompressImageOptions['outputFormat'])
                }
                className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-white"
              >
                <option value="auto">Auto (Smallest Size)</option>
                <option value="original">Keep Original Format</option>
                <option value="image/webp">WEBP (Best Compression)</option>
                <option value="image/jpeg">JPG</option>
                <option value="image/png">Indexed PNG (Quantized)</option>
              </select>
            </div>
          </div>
        )}

        {tool.id === 'resize-image' && (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setResizeMode('percentage')}
                className={`rounded-xl px-4 py-2 text-sm font-medium border ${
                  resizeMode === 'percentage'
                    ? 'border-blue-500 bg-blue-500/15 text-blue-200'
                    : 'border-zinc-800 bg-zinc-950 text-zinc-300'
                }`}
              >
                By Percentage
              </button>
              <button
                type="button"
                onClick={() => setResizeMode('pixels')}
                className={`rounded-xl px-4 py-2 text-sm font-medium border ${
                  resizeMode === 'pixels'
                    ? 'border-blue-500 bg-blue-500/15 text-blue-200'
                    : 'border-zinc-800 bg-zinc-950 text-zinc-300'
                }`}
              >
                Exact Pixels
              </button>
            </div>

            {resizeMode === 'percentage' ? (
              <div className="flex flex-wrap items-center gap-2">
                {[
                  { pct: 75, label: '25% Smaller (75%)' },
                  { pct: 50, label: '50% Smaller (50%)' },
                  { pct: 25, label: '75% Smaller (25%)' },
                ].map((preset) => (
                  <button
                    key={preset.pct}
                    type="button"
                    onClick={() => setResizePct(preset.pct)}
                    className={`rounded-xl px-3.5 py-2 text-xs font-medium border ${
                      resizePct === preset.pct
                        ? 'border-blue-500 bg-blue-500/15 text-blue-200'
                        : 'border-zinc-800 bg-zinc-950 text-zinc-300'
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
                <div className="flex items-center gap-2 ml-2">
                  <span className="text-xs text-zinc-400">Custom %:</span>
                  <input
                    type="number"
                    min={5}
                    max={400}
                    value={resizePct}
                    onChange={(e) => setResizePct(Number(e.target.value) || 50)}
                    className="w-20 rounded-xl border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 text-sm text-white"
                  />
                </div>
              </div>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2 max-w-md">
                <div>
                  <label className="block text-xs font-medium text-zinc-300 mb-1">Width (px)</label>
                  <input
                    type="number"
                    placeholder="Auto"
                    value={resizeWidth}
                    onChange={(e) => setResizeWidth(e.target.value)}
                    className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-300 mb-1">
                    Height (px)
                  </label>
                  <input
                    type="number"
                    placeholder="Auto"
                    value={resizeHeight}
                    onChange={(e) => setResizeHeight(e.target.value)}
                    className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-white"
                  />
                </div>
              </div>
            )}

            <div className="flex flex-wrap gap-6">
              {resizeMode === 'pixels' && (
                <label className="flex items-center gap-2 text-sm text-zinc-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={maintainAspect}
                    onChange={(e) => setMaintainAspect(e.target.checked)}
                    className="rounded border-zinc-800 bg-zinc-950 text-indigo-500"
                  />
                  Maintain aspect ratio
                </label>
              )}
              <label className="flex items-center gap-2 text-sm text-zinc-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={doNotEnlarge}
                  onChange={(e) => setDoNotEnlarge(e.target.checked)}
                  className="rounded border-zinc-800 bg-zinc-950 text-indigo-500"
                />
                Do not enlarge if smaller
              </label>
            </div>
          </div>
        )}

        {tool.id === 'rotate-image' && (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-2">
              {([0, 90, 180, 270] as const).map((deg) => (
                <button
                  key={deg}
                  type="button"
                  onClick={() => setRotateDeg(deg)}
                  className={`rounded-xl px-4 py-2 text-sm font-medium border ${
                    rotateDeg === deg
                      ? 'border-blue-500 bg-blue-500/15 text-blue-200'
                      : 'border-zinc-800 bg-zinc-950 text-zinc-300'
                  }`}
                >
                  {deg === 0 ? '0° (Flip Only)' : `${deg}° Clockwise`}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-6">
              <label className="flex items-center gap-2 text-sm text-zinc-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={flipH}
                  onChange={(e) => setFlipH(e.target.checked)}
                />
                Flip Horizontal
              </label>
              <label className="flex items-center gap-2 text-sm text-zinc-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={flipV}
                  onChange={(e) => setFlipV(e.target.checked)}
                />
                Flip Vertical
              </label>
              <div className="flex items-center gap-2">
                <span className="text-xs text-zinc-400">Apply to:</span>
                <select
                  value={orientationFilter}
                  onChange={(e) =>
                    setOrientationFilter(e.target.value as RotateImageOptions['orientationFilter'])
                  }
                  className="rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-1.5 text-sm text-white"
                >
                  <option value="all">All Images</option>
                  <option value="landscape-only">Landscape Only</option>
                  <option value="portrait-only">Portrait Only</option>
                </select>
              </div>
            </div>
          </div>
        )}

        {tool.id === 'watermark-image' && (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1">Text</label>
              <input
                type="text"
                value={wmText}
                onChange={(e) => setWmText(e.target.value)}
                className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1">
                Opacity ({Math.round(wmOpacity * 100)}%)
              </label>
              <input
                type="range"
                min={0.1}
                max={1}
                step={0.05}
                value={wmOpacity}
                onChange={(e) => setWmOpacity(Number(e.target.value))}
                className="w-full accent-blue-500"
              />
            </div>
            <div className="flex gap-3">
              <div className="flex-1">
                <label className="block text-xs font-medium text-zinc-300 mb-1">Font Size</label>
                <input
                  type="number"
                  min={12}
                  max={140}
                  value={wmFontSize}
                  onChange={(e) => setWmFontSize(Number(e.target.value) || 32)}
                  className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1">Color</label>
                <input
                  type="color"
                  value={wmColor}
                  onChange={(e) => setWmColor(e.target.value)}
                  className="h-9 w-12 cursor-pointer rounded-lg border border-zinc-800 bg-zinc-950 p-0.5"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                Placement (9-Grid)
              </label>
              <div className="grid grid-cols-3 gap-1.5 w-36">
                {GRID_POSITIONS.map((pos) => (
                  <button
                    key={pos.id}
                    type="button"
                    onClick={() => setWmPos(pos.id)}
                    className={`rounded-lg py-1.5 text-xs font-semibold border ${
                      wmPos === pos.id
                        ? 'border-indigo-500 bg-indigo-500/30 text-white'
                        : 'border-zinc-800 bg-zinc-950 text-zinc-400 hover:text-white'
                    }`}
                  >
                    {pos.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {(tool.id === 'convert-to-jpg' || tool.id === 'convert-from-jpg') && (
          <div className="grid gap-4 sm:grid-cols-3">
            {tool.id === 'convert-from-jpg' && (
              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1">
                  Target Format
                </label>
                <select
                  value={convertTarget}
                  onChange={(e) =>
                    setConvertTarget(e.target.value as 'image/jpeg' | 'image/png' | 'image/webp')
                  }
                  className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-white"
                >
                  <option value="image/png">PNG (Lossless)</option>
                  <option value="image/webp">WEBP (Modern Web)</option>
                </select>
              </div>
            )}
            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1">
                Quality ({Math.round(convertQuality * 100)}%)
              </label>
              <input
                type="range"
                min={0.4}
                max={1}
                step={0.05}
                value={convertQuality}
                onChange={(e) => setConvertQuality(Number(e.target.value))}
                className="w-full accent-blue-500"
              />
            </div>
            {tool.id === 'convert-to-jpg' && (
              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1">
                  Transparency Fill Color
                </label>
                <input
                  type="color"
                  value={convertBg}
                  onChange={(e) => setConvertBg(e.target.value)}
                  className="h-9 w-16 cursor-pointer rounded-lg border border-zinc-800 bg-zinc-950 p-0.5"
                />
              </div>
            )}
          </div>
        )}

        {error && (
          <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
            {error}
          </div>
        )}

        <button
          type="button"
          disabled={processing || items.length === 0}
          onClick={handleRun}
          className="inline-flex items-center gap-2 rounded-xl bg-zinc-100 px-5 py-2.5 text-xs font-semibold text-zinc-950 hover:bg-white disabled:opacity-40"
        >
          {processing ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Processing Images...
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
        zipBaseName={`${tool.slug}_images.zip`}
        onReset={() => setResults([])}
      />
    </div>
  );
};
