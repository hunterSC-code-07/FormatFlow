import React, { useState } from 'react';
import { Loader2, Play } from 'lucide-react';
import {
  addPageNumbers,
  addPdfWatermark,
  imagesToPdf,
  mergePdfs,
  PageNumberOptions,
  pdfToImages,
  PdfWatermarkOptions,
  rotatePdf,
} from '../../engines/pdfEngine';
import { useFileQueue } from '../../hooks/useFileQueue';
import { ProcessedArtifact, ToolDefinition } from '../../types/tools';
import { readFileAsUint8Array } from '../../utils/fileHelpers';
import { DropZone } from '../DropZone';
import { FileQueueList } from '../FileQueueList';
import { ResultsPanel } from '../ResultsPanel';
import { getLocalCorporatePresets } from '../../services/gatewayClient';

interface PdfBatchToolWorkspaceProps {
  tool: ToolDefinition;
}

export const PdfBatchToolWorkspace: React.FC<PdfBatchToolWorkspaceProps> = ({ tool }) => {
  const { items, addFiles, removeItem, clearAll, sortItems, moveItem } = useFileQueue(
    tool.multiple
  );
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [results, setResults] = useState<ProcessedArtifact[]>([]);

  // Merge options
  const [mergeOutputName, setMergeOutputName] = useState('formatflow_merged.pdf');

  // Rotate options
  const [rotateDegrees, setRotateDegrees] = useState<90 | 180 | 270>(90);

  // Page number options
  const [numPosition, setNumPosition] = useState<PageNumberOptions['position']>('bottom-center');
  const [numStart, setNumStart] = useState(1);
  const [numFontSize, setNumFontSize] = useState(11);
  const [numFormat, setNumFormat] = useState<PageNumberOptions['format']>('page-of-total');
  const [numColor, setNumColor] = useState('#334155');

  // Watermark options
  const [wmText, setWmText] = useState('CONFIDENTIAL');
  const [wmOpacity, setWmOpacity] = useState(0.25);
  const [wmFontSize, setWmFontSize] = useState(44);
  const [wmAngle, setWmAngle] = useState(35);
  const [wmColor, setWmColor] = useState('#4f46e5');
  const [wmPosition, setWmPosition] = useState<PdfWatermarkOptions['position']>('center');

  // Image -> PDF options
  const [pageSize, setPageSize] = useState<'fit' | 'a4' | 'letter'>('a4');
  const [orientation, setOrientation] = useState<'portrait' | 'landscape' | 'auto'>('auto');
  const [margin, setMargin] = useState(24);
  const [imgPdfName, setImgPdfName] = useState('formatflow_images.pdf');

  // PDF -> JPG options
  const [imgFormat, setImgFormat] = useState<'image/jpeg' | 'image/png'>('image/jpeg');
  const [renderScale, setRenderScale] = useState(2);
  const [imgQuality, setImgQuality] = useState(0.92);

  const handleRun = async () => {
    if (items.length === 0) {
      setError('Please add at least one file first.');
      return;
    }
    setProcessing(true);
    setError(null);
    setResults([]);

    try {
      if (tool.id === 'merge-pdf') {
        const inputs = await Promise.all(
          items.map(async (item) => ({
            id: item.id,
            name: item.name,
            data: await readFileAsUint8Array(item.file),
          }))
        );
        const merged = await mergePdfs(inputs, mergeOutputName);
        setResults([merged]);
      } else if (tool.id === 'rotate-pdf') {
        const out: ProcessedArtifact[] = [];
        for (const item of items) {
          const data = await readFileAsUint8Array(item.file);
          out.push(await rotatePdf(data, rotateDegrees, item.name));
        }
        setResults(out);
      } else if (tool.id === 'add-page-numbers') {
        const out: ProcessedArtifact[] = [];
        for (const item of items) {
          const data = await readFileAsUint8Array(item.file);
          out.push(
            await addPageNumbers(
              data,
              {
                position: numPosition,
                startNumber: numStart,
                fontSize: numFontSize,
                margin: 24,
                format: numFormat,
                colorHex: numColor,
              },
              item.name
            )
          );
        }
        setResults(out);
      } else if (tool.id === 'watermark-pdf') {
        const out: ProcessedArtifact[] = [];
        for (const item of items) {
          const data = await readFileAsUint8Array(item.file);
          out.push(
            await addPdfWatermark(
              data,
              {
                text: wmText,
                opacity: wmOpacity,
                fontSize: wmFontSize,
                angle: wmAngle,
                colorHex: wmColor,
                position: wmPosition,
              },
              item.name
            )
          );
        }
        setResults(out);
      } else if (tool.id === 'jpg-to-pdf') {
        const imgs = await Promise.all(
          items.map(async (item) => ({
            name: item.name,
            mimeType: item.type || 'image/jpeg',
            data: await readFileAsUint8Array(item.file),
          }))
        );
        const pdfArt = await imagesToPdf(imgs, {
          pageSize,
          orientation,
          margin,
          outputName: imgPdfName,
        });
        setResults([pdfArt]);
      } else if (tool.id === 'pdf-to-jpg') {
        const data = await readFileAsUint8Array(items[0].file);
        const out = await pdfToImages(data, {
          format: imgFormat,
          scale: renderScale,
          quality: imgQuality,
          baseName: items[0].name,
        });
        setResults(out);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'An error occurred during processing.');
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div className="space-y-6">
      <DropZone
        accept={tool.acceptedExtensions.join(',')}
        multiple={tool.multiple}
        label={
          tool.multiple
            ? `Drop ${tool.acceptedExtensions.join(' / ').toUpperCase()} files here`
            : `Drop a ${tool.acceptedExtensions.join(' / ').toUpperCase()} file here`
        }
        sublabel={tool.shortDescription}
        onFilesSelected={(files) => {
          setResults([]);
          setError(null);
          addFiles(files);
        }}
      />

      <FileQueueList
        items={items}
        allowReorder={tool.id === 'merge-pdf' || tool.id === 'jpg-to-pdf'}
        onSort={tool.multiple ? sortItems : undefined}
        onMove={tool.id === 'merge-pdf' || tool.id === 'jpg-to-pdf' ? moveItem : undefined}
        onRemove={removeItem}
        onClearAll={() => {
          clearAll();
          setResults([]);
        }}
      />

      {/* Tool-specific controls */}
      <div className="rounded-xl border border-zinc-800 bg-[#111114] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold uppercase tracking-wider text-zinc-400">
            {tool.name} Options
          </h3>
          {(tool.id === 'watermark-pdf' || tool.id === 'add-page-numbers') && (
            <button
              type="button"
              onClick={() => {
                const p = getLocalCorporatePresets();
                if (tool.id === 'watermark-pdf') {
                  setWmText(p.watermark_text);
                  setWmColor(p.watermark_color);
                  setWmOpacity(p.watermark_opacity);
                } else {
                  setNumFormat(p.page_number_format);
                  setNumPosition(p.page_number_position);
                }
              }}
              className="rounded-md border border-zinc-800 bg-zinc-950 px-2.5 py-1 text-[11px] font-medium text-zinc-300 hover:border-zinc-700 hover:text-white"
            >
              Apply Corporate Preset
            </button>
          )}
        </div>

        {tool.id === 'merge-pdf' && (
          <div className="max-w-md">
            <label className="block text-xs font-medium text-zinc-300 mb-1.5">
              Output PDF Filename
            </label>
            <input
              type="text"
              value={mergeOutputName}
              onChange={(e) => setMergeOutputName(e.target.value)}
              className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-white focus:border-indigo-500 focus:outline-none"
            />
          </div>
        )}

        {tool.id === 'rotate-pdf' && (
          <div className="flex flex-wrap gap-2">
            {([90, 180, 270] as const).map((deg) => (
              <button
                key={deg}
                type="button"
                onClick={() => setRotateDegrees(deg)}
                className={`rounded-xl px-4 py-2 text-sm font-medium border transition-colors ${
                  rotateDegrees === deg
                    ? 'border-blue-500 bg-blue-500/15 text-blue-200'
                    : 'border-zinc-800 bg-zinc-950 text-zinc-300 hover:bg-zinc-900'
                }`}
              >
                Rotate {deg}° Clockwise
              </button>
            ))}
          </div>
        )}

        {tool.id === 'add-page-numbers' && (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1">Position</label>
              <select
                value={numPosition}
                onChange={(e) => setNumPosition(e.target.value as PageNumberOptions['position'])}
                className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-white"
              >
                <option value="bottom-center">Bottom Center</option>
                <option value="bottom-right">Bottom Right</option>
                <option value="bottom-left">Bottom Left</option>
                <option value="top-center">Top Center</option>
                <option value="top-right">Top Right</option>
                <option value="top-left">Top Left</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1">Format</label>
              <select
                value={numFormat}
                onChange={(e) => setNumFormat(e.target.value as PageNumberOptions['format'])}
                className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-white"
              >
                <option value="page-of-total">Page 1 of N</option>
                <option value="number">1, 2, 3...</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1">Start Number</label>
              <input
                type="number"
                min={1}
                value={numStart}
                onChange={(e) => setNumStart(Math.max(1, Number(e.target.value) || 1))}
                className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-white"
              />
            </div>
            <div className="flex gap-2">
              <div className="flex-1">
                <label className="block text-xs font-medium text-zinc-300 mb-1">Font Size</label>
                <input
                  type="number"
                  min={8}
                  max={36}
                  value={numFontSize}
                  onChange={(e) => setNumFontSize(Number(e.target.value) || 11)}
                  className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1">Color</label>
                <input
                  type="color"
                  value={numColor}
                  onChange={(e) => setNumColor(e.target.value)}
                  className="h-9 w-12 cursor-pointer rounded-lg border border-zinc-800 bg-zinc-950 p-0.5"
                />
              </div>
            </div>
          </div>
        )}

        {tool.id === 'watermark-pdf' && (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1">Watermark Text</label>
              <input
                type="text"
                value={wmText}
                onChange={(e) => setWmText(e.target.value)}
                className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1">Placement</label>
              <select
                value={wmPosition}
                onChange={(e) => setWmPosition(e.target.value as PdfWatermarkOptions['position'])}
                className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-white"
              >
                <option value="center">Centered</option>
                <option value="tiled">Tiled Grid</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1">
                Opacity ({Math.round(wmOpacity * 100)}%)
              </label>
              <input
                type="range"
                min={0.05}
                max={0.9}
                step={0.05}
                value={wmOpacity}
                onChange={(e) => setWmOpacity(Number(e.target.value))}
                className="w-full accent-blue-500"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1">Font Size</label>
              <input
                type="number"
                min={14}
                max={120}
                value={wmFontSize}
                onChange={(e) => setWmFontSize(Number(e.target.value) || 40)}
                className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1">
                Rotation ({wmAngle}°)
              </label>
              <input
                type="range"
                min={-90}
                max={90}
                step={5}
                value={wmAngle}
                onChange={(e) => setWmAngle(Number(e.target.value))}
                className="w-full accent-blue-500"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1">Color</label>
              <input
                type="color"
                value={wmColor}
                onChange={(e) => setWmColor(e.target.value)}
                className="h-9 w-16 cursor-pointer rounded-lg border border-zinc-800 bg-zinc-950 p-0.5"
              />
            </div>
          </div>
        )}

        {tool.id === 'jpg-to-pdf' && (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1">Page Size</label>
              <select
                value={pageSize}
                onChange={(e) => setPageSize(e.target.value as 'fit' | 'a4' | 'letter')}
                className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-white"
              >
                <option value="a4">A4</option>
                <option value="letter">US Letter</option>
                <option value="fit">Fit to Image</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1">Orientation</label>
              <select
                value={orientation}
                disabled={pageSize === 'fit'}
                onChange={(e) =>
                  setOrientation(e.target.value as 'portrait' | 'landscape' | 'auto')
                }
                className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-white disabled:opacity-40"
              >
                <option value="auto">Auto (Match Image)</option>
                <option value="portrait">Portrait</option>
                <option value="landscape">Landscape</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1">Margin (pt)</label>
              <select
                value={margin}
                onChange={(e) => setMargin(Number(e.target.value))}
                className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-white"
              >
                <option value={0}>No Margin (0 pt)</option>
                <option value={24}>Small (24 pt)</option>
                <option value={48}>Large (48 pt)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1">Output Filename</label>
              <input
                type="text"
                value={imgPdfName}
                onChange={(e) => setImgPdfName(e.target.value)}
                className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-white"
              />
            </div>
          </div>
        )}

        {tool.id === 'pdf-to-jpg' && (
          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1">Output Format</label>
              <select
                value={imgFormat}
                onChange={(e) => setImgFormat(e.target.value as 'image/jpeg' | 'image/png')}
                className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-white"
              >
                <option value="image/jpeg">JPG (Smaller Size)</option>
                <option value="image/png">PNG (Lossless)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1">
                Render Resolution ({renderScale}x)
              </label>
              <select
                value={renderScale}
                onChange={(e) => setRenderScale(Number(e.target.value))}
                className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-white"
              >
                <option value={1}>Standard (1x / 72 DPI)</option>
                <option value={2}>High (2x / 144 DPI)</option>
                <option value={3}>Ultra (3x / 216 DPI)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1">
                JPG Quality ({Math.round(imgQuality * 100)}%)
              </label>
              <input
                type="range"
                min={0.4}
                max={1}
                step={0.04}
                disabled={imgFormat === 'image/png'}
                value={imgQuality}
                onChange={(e) => setImgQuality(Number(e.target.value))}
                className="w-full accent-blue-500 disabled:opacity-40"
              />
            </div>
          </div>
        )}

        {error && (
          <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
            {error}
          </div>
        )}

        <div className="pt-2">
          <button
            type="button"
            disabled={processing || items.length === 0}
            onClick={handleRun}
            className="inline-flex items-center gap-2 rounded-xl bg-zinc-100 px-5 py-2.5 text-xs font-semibold text-zinc-950 hover:bg-white disabled:opacity-40 disabled:pointer-events-none transition-all"
          >
            {processing ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Processing Locally...
              </>
            ) : (
              <>
                <Play className="h-4 w-4" />
                Run {tool.name}
              </>
            )}
          </button>
        </div>
      </div>

      <ResultsPanel
        artifacts={results}
        zipBaseName={`${tool.slug}_output.zip`}
        onReset={() => setResults([])}
      />
    </div>
  );
};
