import React, { useState } from 'react';
import { Copy, Loader2, Play } from 'lucide-react';
import { useFileQueue } from '../../hooks/useFileQueue';
import {
  AiHealthStatus,
  PdfSummaryResponse,
  runOcrPdfAi,
  runRemoveBackgroundAi,
  runSummarizePdfAi,
  runTranslatePdfAi,
  runUpscaleImageAi,
} from '../../services/aiClient';
import { ProcessedArtifact, ToolDefinition } from '../../types/tools';
import { AiStatusBanner } from '../AiStatusBanner';
import { DropZone } from '../DropZone';
import { FileQueueList } from '../FileQueueList';
import { ResultsPanel } from '../ResultsPanel';

interface AiToolWorkspaceProps {
  tool: ToolDefinition;
}

export const AiToolWorkspace: React.FC<AiToolWorkspaceProps> = ({ tool }) => {
  const { items, addFiles, removeItem, clearAll, sortItems } = useFileQueue(tool.multiple);
  const [aiHealth, setAiHealth] = useState<AiHealthStatus | null>(null);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [results, setResults] = useState<ProcessedArtifact[]>([]);

  // Options
  const [tier, setTier] = useState<'standard' | 'advanced'>('standard');
  const [ocrLang, setOcrLang] = useState('eng');
  const [targetLang, setTargetLang] = useState('Spanish');
  const [upscaleFactor, setUpscaleFactor] = useState<2 | 4>(2);
  const [upscaleFmt, setUpscaleFmt] = useState<'png' | 'jpg'>('png');

  // Text / summary output previews
  const [summaryData, setSummaryData] = useState<PdfSummaryResponse | null>(null);
  const [textPreview, setTextPreview] = useState<string | null>(null);

  const handleRun = async () => {
    if (items.length === 0) {
      setError('Add at least one file first.');
      return;
    }
    setProcessing(true);
    setError(null);
    setResults([]);
    setSummaryData(null);
    setTextPreview(null);

    try {
      if (tool.id === 'ocr-pdf') {
        const out: ProcessedArtifact[] = [];
        const texts: string[] = [];
        for (const item of items) {
          const res = await runOcrPdfAi(item.file, tier, ocrLang);
          out.push(res.artifact);
          if (res.extractedText) texts.push(`=== ${item.name} ===\n${res.extractedText}`);
        }
        setResults(out);
        if (texts.length > 0) setTextPreview(texts.join('\n\n'));
      } else if (tool.id === 'ai-summarizer') {
        const summary = await runSummarizePdfAi(items[0].file, tier);
        setSummaryData(summary);
      } else if (tool.id === 'translate-pdf') {
        const res = await runTranslatePdfAi(items[0].file, targetLang);
        setResults([res.artifact]);
        if (res.preview) setTextPreview(res.preview);
      } else if (tool.id === 'remove-background') {
        const out: ProcessedArtifact[] = [];
        for (const item of items) {
          out.push(await runRemoveBackgroundAi(item.file));
        }
        setResults(out);
      } else if (tool.id === 'upscale-image') {
        const out: ProcessedArtifact[] = [];
        for (const item of items) {
          out.push(await runUpscaleImageAi(item.file, upscaleFactor, upscaleFmt));
        }
        setResults(out);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'AI processing failed.');
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div className="space-y-6">
      <AiStatusBanner onHealthChange={setAiHealth} />

      <DropZone
        accept={tool.acceptedExtensions.join(',')}
        multiple={tool.multiple}
        label={`Drop ${tool.acceptedExtensions.join(' / ').toUpperCase()} files here`}
        sublabel={tool.shortDescription}
        onFilesSelected={(files) => {
          setResults([]);
          setSummaryData(null);
          setTextPreview(null);
          setError(null);
          addFiles(files);
        }}
      />

      <FileQueueList
        items={items}
        allowReorder={false}
        onSort={tool.multiple ? sortItems : undefined}
        onRemove={removeItem}
        onClearAll={() => {
          clearAll();
          setResults([]);
          setSummaryData(null);
          setTextPreview(null);
        }}
      />

      <div className="rounded-xl border border-zinc-800 bg-[#111114] p-5 space-y-4">
        <h3 className="text-sm font-semibold uppercase tracking-wider text-zinc-400">
          {tool.name} Options
        </h3>

        {(tool.id === 'ocr-pdf' || tool.id === 'ai-summarizer') && (
          <div className="grid gap-4 sm:grid-cols-2 max-w-xl">
            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1">AI Tier</label>
              <select
                value={tier}
                onChange={(e) => setTier(e.target.value as 'standard' | 'advanced')}
                className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-white"
              >
                <option value="standard">Standard Tier</option>
                <option value="advanced">Advanced Tier (Higher Detail / 300 DPI)</option>
              </select>
            </div>
            {tool.id === 'ocr-pdf' && (
              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1">
                  OCR Language Code
                </label>
                <input
                  type="text"
                  value={ocrLang}
                  onChange={(e) => setOcrLang(e.target.value)}
                  placeholder="eng, spa, fra, deu"
                  className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-white"
                />
              </div>
            )}
          </div>
        )}

        {tool.id === 'translate-pdf' && (
          <div className="max-w-xs">
            <label className="block text-xs font-medium text-zinc-300 mb-1">
              Target Language
            </label>
            <select
              value={targetLang}
              onChange={(e) => setTargetLang(e.target.value)}
              className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-white"
            >
              {['Spanish', 'French', 'German', 'Portuguese', 'Italian', 'Japanese', 'Hindi', 'Chinese'].map(
                (lang) => (
                  <option key={lang} value={lang}>
                    {lang}
                  </option>
                )
              )}
            </select>
          </div>
        )}

        {tool.id === 'upscale-image' && (
          <div className="grid gap-4 sm:grid-cols-2 max-w-md">
            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1">Scale Factor</label>
              <select
                value={upscaleFactor}
                onChange={(e) => setUpscaleFactor(Number(e.target.value) === 4 ? 4 : 2)}
                className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-white"
              >
                <option value={2}>2x Super-Resolution</option>
                <option value={4}>4x Ultra-Resolution</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1">Output Format</label>
              <select
                value={upscaleFmt}
                onChange={(e) => setUpscaleFmt(e.target.value as 'png' | 'jpg')}
                className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-white"
              >
                <option value="png">PNG (Lossless)</option>
                <option value="jpg">JPG</option>
              </select>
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
          disabled={processing || items.length === 0 || aiHealth?.online === false}
          onClick={handleRun}
          className="inline-flex items-center gap-2 rounded-xl bg-zinc-100 px-5 py-2.5 text-xs font-semibold text-zinc-950 hover:bg-white disabled:opacity-40 disabled:pointer-events-none"
        >
          {processing ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Running AI Pipeline...
            </>
          ) : (
            <>
              <Play className="h-4 w-4" />
              Run {tool.name}
            </>
          )}
        </button>
      </div>

      {summaryData && (
        <div className="rounded-2xl border border-violet-500/30 bg-violet-950/20 p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-bold text-white">Document Summary</h3>
              <p className="text-xs text-violet-300">
                Engine: {summaryData.engine}
                {summaryData.page_count ? ` · ${summaryData.page_count} page(s)` : ''}
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                void navigator.clipboard?.writeText(
                  `${summaryData.summary}\n\nKey Points:\n${summaryData.key_points
                    .map((k) => `- ${k}`)
                    .join('\n')}`
                )
              }
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-1.5 text-xs text-zinc-200 hover:bg-zinc-900"
            >
              <Copy className="h-3.5 w-3.5" />
              Copy Summary
            </button>
          </div>
          <p className="text-sm text-zinc-200 leading-relaxed">{summaryData.summary}</p>
          {summaryData.key_points.length > 0 && (
            <div>
              <h4 className="text-xs font-semibold uppercase tracking-wider text-zinc-400 mb-2">
                Key Points
              </h4>
              <ul className="list-disc pl-5 space-y-1.5 text-sm text-zinc-300">
                {summaryData.key_points.map((pt, i) => (
                  <li key={i}>{pt}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      {textPreview && (
        <div className="rounded-xl border border-zinc-800 bg-[#111114] p-5 space-y-2">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
              Extracted / Translated Text Preview
            </h3>
            <button
              type="button"
              onClick={() => void navigator.clipboard?.writeText(textPreview)}
              className="inline-flex items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1 text-xs text-zinc-200"
            >
              <Copy className="h-3 w-3" />
              Copy
            </button>
          </div>
          <pre className="max-h-64 overflow-y-auto whitespace-pre-wrap rounded-xl bg-zinc-950 p-3 text-xs text-zinc-300 border border-zinc-800">
            {textPreview}
          </pre>
        </div>
      )}

      <ResultsPanel
        artifacts={results}
        zipBaseName={`${tool.slug}_ai_output.zip`}
        onReset={() => setResults([])}
      />
    </div>
  );
};
