import React, { useState } from 'react';
import { Film, Loader2, Sparkles } from 'lucide-react';
import { createAnimatedGifFromImages } from '../../engines/gifEncoder';
import { renderPhotoEditAndMeme } from '../../engines/imageEffectsEngine';
import { useFileQueue } from '../../hooks/useFileQueue';
import { ProcessedArtifact, ToolDefinition } from '../../types/tools';
import { readFileAsUint8Array } from '../../utils/fileHelpers';
import { DropZone } from '../DropZone';
import { FileQueueList } from '../FileQueueList';
import { ResultsPanel } from '../ResultsPanel';

interface AnimatedGifAndMemeWorkspaceProps {
  tool: ToolDefinition;
}

export const AnimatedGifAndMemeWorkspace: React.FC<AnimatedGifAndMemeWorkspaceProps> = ({
  tool,
}) => {
  const isGif = tool.id === 'animated-gif';
  const { items, addFiles, removeItem, clearAll, sortItems, moveItem } = useFileQueue(isGif);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [results, setResults] = useState<ProcessedArtifact[]>([]);

  // Animated GIF options
  const [gifWidth, setGifWidth] = useState(480);
  const [gifHeight, setGifHeight] = useState(360);
  const [delayMs, setDelayMs] = useState(400);
  const [loop, setLoop] = useState(true);
  const [gifName, setGifName] = useState('formatflow_animation.gif');

  // Photo / Meme options
  const [topCaption, setTopCaption] = useState('');
  const [bottomCaption, setBottomCaption] = useState('');
  const [captionSize, setCaptionSize] = useState(44);
  const [captionColor, setCaptionColor] = useState('#ffffff');
  const [brightness, setBrightness] = useState(100);
  const [contrast, setContrast] = useState(100);
  const [saturate, setSaturate] = useState(100);
  const [grayscale, setGrayscale] = useState(0);
  const [sepia, setSepia] = useState(0);
  const [frameWidth, setFrameWidth] = useState(0);
  const [frameColor, setFrameColor] = useState('#ffffff');

  const handleRun = async () => {
    if (items.length === 0) {
      setError('Add image file(s) first.');
      return;
    }
    setProcessing(true);
    setError(null);
    setResults([]);

    try {
      if (isGif) {
        const imgs = await Promise.all(
          items.map(async (item) => ({
            name: item.name,
            mimeType: item.type || 'image/jpeg',
            data: await readFileAsUint8Array(item.file),
          }))
        );
        const gif = await createAnimatedGifFromImages(imgs, {
          width: gifWidth,
          height: gifHeight,
          delayMs,
          loop,
          outputName: gifName,
        });
        setResults([gif]);
      } else {
        const item = items[0];
        const data = await readFileAsUint8Array(item.file);
        const edited = await renderPhotoEditAndMeme(data, item.name, item.type || 'image/jpeg', {
          brightness,
          contrast,
          saturate,
          grayscale,
          sepia,
          frameWidth,
          frameColorHex: frameColor,
          topCaption,
          bottomCaption,
          captionColorHex: captionColor,
          captionSize,
          outputFormat: 'image/jpeg',
        });
        setResults([edited]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Processing failed.');
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div className="space-y-6">
      <DropZone
        accept={tool.acceptedExtensions.join(',')}
        multiple={isGif}
        label={isGif ? 'Drop 2+ images to build an animated GIF' : 'Drop an image to edit or caption'}
        sublabel={tool.shortDescription}
        onFilesSelected={(files) => {
          setResults([]);
          setError(null);
          addFiles(files);
        }}
      />

      <FileQueueList
        items={items}
        allowReorder={isGif}
        onSort={isGif ? sortItems : undefined}
        onMove={isGif ? moveItem : undefined}
        onRemove={removeItem}
        onClearAll={() => {
          clearAll();
          setResults([]);
        }}
      />

      <div className="rounded-xl border border-zinc-800 bg-[#111114] p-5 space-y-4">
        <h3 className="text-sm font-semibold uppercase tracking-wider text-zinc-400">
          {tool.name} Controls
        </h3>

        {isGif ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="block text-xs text-zinc-300 mb-1">Width (px)</label>
              <input
                type="number"
                min={64}
                max={1280}
                value={gifWidth}
                onChange={(e) => setGifWidth(Number(e.target.value) || 480)}
                className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-white"
              />
            </div>
            <div>
              <label className="block text-xs text-zinc-300 mb-1">Height (px)</label>
              <input
                type="number"
                min={64}
                max={1280}
                value={gifHeight}
                onChange={(e) => setGifHeight(Number(e.target.value) || 360)}
                className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-white"
              />
            </div>
            <div>
              <label className="block text-xs text-zinc-300 mb-1">
                Frame Duration ({delayMs} ms)
              </label>
              <input
                type="range"
                min={80}
                max={2000}
                step={40}
                value={delayMs}
                onChange={(e) => setDelayMs(Number(e.target.value))}
                className="w-full accent-blue-500"
              />
            </div>
            <div className="space-y-2">
              <label className="block text-xs text-zinc-300">Filename</label>
              <input
                type="text"
                value={gifName}
                onChange={(e) => setGifName(e.target.value)}
                className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-1.5 text-sm text-white"
              />
              <label className="flex items-center gap-2 text-xs text-zinc-300 cursor-pointer">
                <input type="checkbox" checked={loop} onChange={(e) => setLoop(e.target.checked)} />
                Loop infinitely
              </label>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs text-zinc-300 mb-1">Top Caption</label>
                <input
                  type="text"
                  value={topCaption}
                  onChange={(e) => setTopCaption(e.target.value)}
                  placeholder="WHEN THE BUILD PASSES"
                  className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-zinc-300 mb-1">Bottom Caption</label>
                <input
                  type="text"
                  value={bottomCaption}
                  onChange={(e) => setBottomCaption(e.target.value)}
                  placeholder="ON THE FIRST TRY"
                  className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-white"
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-3 lg:grid-cols-6 text-xs">
              <label className="text-zinc-300">
                Brightness ({brightness}%)
                <input
                  type="range"
                  min={50}
                  max={150}
                  value={brightness}
                  onChange={(e) => setBrightness(Number(e.target.value))}
                  className="w-full accent-blue-500"
                />
              </label>
              <label className="text-zinc-300">
                Contrast ({contrast}%)
                <input
                  type="range"
                  min={50}
                  max={150}
                  value={contrast}
                  onChange={(e) => setContrast(Number(e.target.value))}
                  className="w-full accent-blue-500"
                />
              </label>
              <label className="text-zinc-300">
                Saturation ({saturate}%)
                <input
                  type="range"
                  min={0}
                  max={200}
                  value={saturate}
                  onChange={(e) => setSaturate(Number(e.target.value))}
                  className="w-full accent-blue-500"
                />
              </label>
              <label className="text-zinc-300">
                Grayscale ({grayscale}%)
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={grayscale}
                  onChange={(e) => setGrayscale(Number(e.target.value))}
                  className="w-full accent-blue-500"
                />
              </label>
              <label className="text-zinc-300">
                Sepia ({sepia}%)
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={sepia}
                  onChange={(e) => setSepia(Number(e.target.value))}
                  className="w-full accent-blue-500"
                />
              </label>
              <label className="text-zinc-300">
                Frame (px)
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={frameWidth}
                  onChange={(e) => setFrameWidth(Number(e.target.value) || 0)}
                  className="mt-1 w-full rounded-lg border border-zinc-800 bg-zinc-950 px-2 py-1 text-white"
                />
              </label>
            </div>

            <div className="flex flex-wrap gap-4 items-center text-xs">
              <label className="flex items-center gap-2 text-zinc-300">
                Caption Size
                <input
                  type="number"
                  min={16}
                  max={120}
                  value={captionSize}
                  onChange={(e) => setCaptionSize(Number(e.target.value) || 44)}
                  className="w-16 rounded-lg border border-zinc-800 bg-zinc-950 px-2 py-1 text-white"
                />
              </label>
              <label className="flex items-center gap-2 text-zinc-300">
                Caption Color
                <input
                  type="color"
                  value={captionColor}
                  onChange={(e) => setCaptionColor(e.target.value)}
                  className="h-7 w-10 rounded border border-zinc-800 bg-zinc-950"
                />
              </label>
              <label className="flex items-center gap-2 text-zinc-300">
                Frame Color
                <input
                  type="color"
                  value={frameColor}
                  onChange={(e) => setFrameColor(e.target.value)}
                  className="h-7 w-10 rounded border border-zinc-800 bg-zinc-950"
                />
              </label>
            </div>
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
              Rendering...
            </>
          ) : (
            <>
              {isGif ? <Film className="h-4 w-4" /> : <Sparkles className="h-4 w-4" />}
              {isGif ? 'Generate Animated GIF' : 'Render Edited Image'}
            </>
          )}
        </button>
      </div>

      <ResultsPanel artifacts={results} onReset={() => setResults([])} />
    </div>
  );
};
