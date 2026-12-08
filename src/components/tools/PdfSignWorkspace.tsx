import React, { useRef, useState } from 'react';
import { Eraser, Loader2, PenTool } from 'lucide-react';
import { signPdfDocument } from '../../engines/pdfAdvancedEngine';
import { useFileQueue } from '../../hooks/useFileQueue';
import { ProcessedArtifact, ToolDefinition } from '../../types/tools';
import { readFileAsUint8Array } from '../../utils/fileHelpers';
import { DropZone } from '../DropZone';
import { ResultsPanel } from '../ResultsPanel';

interface PdfSignWorkspaceProps {
  tool: ToolDefinition;
}

export const PdfSignWorkspace: React.FC<PdfSignWorkspaceProps> = ({ tool }) => {
  const { items, addFiles } = useFileQueue(false);
  const active = items[0];

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [drawing, setDrawing] = useState(false);
  const [hasStroke, setHasStroke] = useState(false);
  const [sigMode, setSigMode] = useState<'draw' | 'type'>('draw');
  const [typedName, setTypedName] = useState('Alex Morgan');
  const [signerName, setSignerName] = useState('Alex Morgan');
  const [signerEmail, setSignerEmail] = useState('alex@example.com');
  const [reason, setReason] = useState('Approved and signed');
  const [level, setLevel] = useState<'SES' | 'AES'>('AES');
  const [pageNum, setPageNum] = useState(1);
  const [xPercent, setXPercent] = useState(60);
  const [yPercent, setYPercent] = useState(78);
  const [widthPt, setWidthPt] = useState(150);
  const [includeCert, setIncludeCert] = useState(true);

  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [results, setResults] = useState<ProcessedArtifact[]>([]);

  const getCtxPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.setPointerCapture(e.pointerId);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const pt = getCtxPoint(e);
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(pt.x, pt.y);
    setDrawing(true);
    setHasStroke(true);
  };

  const onPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawing || !canvasRef.current) return;
    const ctx = canvasRef.current.getContext('2d');
    if (!ctx) return;
    const pt = getCtxPoint(e);
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();
  };

  const onPointerUp = () => setDrawing(false);

  const clearPad = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    ctx?.clearRect(0, 0, canvas.width, canvas.height);
    setHasStroke(false);
  };

  const buildSignaturePngBytes = async (): Promise<Uint8Array> => {
    if (sigMode === 'draw') {
      if (!hasStroke || !canvasRef.current) {
        throw new Error('Draw your signature on the pad first (or switch to Typed Signature).');
      }
      const blob = await new Promise<Blob | null>((resolve) =>
        canvasRef.current!.toBlob((b) => resolve(b), 'image/png')
      );
      if (!blob) throw new Error('Could not export drawn signature.');
      return new Uint8Array(await blob.arrayBuffer());
    }

    if (!typedName.trim()) {
      throw new Error('Enter text for your typed signature.');
    }
    const offscreen = document.createElement('canvas');
    offscreen.width = 480;
    offscreen.height = 140;
    const ctx = offscreen.getContext('2d');
    if (!ctx) throw new Error('Canvas unavailable.');
    ctx.fillStyle = '#0f172a';
    ctx.font = 'italic 54px Georgia, "Times New Roman", serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(typedName.trim(), 240, 72, 440);
    const blob = await new Promise<Blob | null>((resolve) =>
      offscreen.toBlob((b) => resolve(b), 'image/png')
    );
    if (!blob) throw new Error('Failed to render typed signature.');
    return new Uint8Array(await blob.arrayBuffer());
  };

  const handleSign = async () => {
    if (!active) {
      setError('Upload a PDF document to sign.');
      return;
    }
    setProcessing(true);
    setError(null);
    setResults([]);
    try {
      const sigBytes = await buildSignaturePngBytes();
      const data = await readFileAsUint8Array(active.file);
      const { signedPdf, auditJson } = await signPdfDocument(
        data,
        {
          signaturePngBytes: sigBytes,
          signerName,
          signerEmail,
          reason,
          level,
          pageIndex: Math.max(0, pageNum - 1),
          xPercent,
          yPercent,
          widthPt,
          includeAuditTrailPage: includeCert,
        },
        active.name
      );
      setResults([signedPdf, auditJson]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to sign PDF.');
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div className="space-y-6">
      <DropZone
        accept=".pdf"
        multiple={false}
        label="Drop a PDF document to sign"
        sublabel={tool.shortDescription}
        onFilesSelected={(files) => {
          setResults([]);
          setError(null);
          addFiles(files);
        }}
      />

      <div className="rounded-xl border border-zinc-800 bg-[#111114] p-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold uppercase tracking-wider text-zinc-400">
            Electronic Signature (SES / AES)
          </h3>
          <div className="flex gap-2">
            {(['SES', 'AES'] as const).map((lvl) => (
              <button
                key={lvl}
                type="button"
                onClick={() => setLevel(lvl)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold border ${
                  level === lvl
                    ? 'border-blue-500 bg-blue-500/15 text-blue-200'
                    : 'border-zinc-800 bg-zinc-950 text-zinc-400'
                }`}
              >
                {lvl === 'SES' ? 'SES (Simple)' : 'AES (Advanced + SHA-256)'}
              </button>
            ))}
          </div>
        </div>

        {/* Draw or Type Signature */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setSigMode('draw')}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium border ${
                  sigMode === 'draw'
                    ? 'border-indigo-500 bg-indigo-500/20 text-white'
                    : 'border-zinc-800 bg-zinc-950 text-zinc-400'
                }`}
              >
                Draw Signature
              </button>
              <button
                type="button"
                onClick={() => setSigMode('type')}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium border ${
                  sigMode === 'type'
                    ? 'border-indigo-500 bg-indigo-500/20 text-white'
                    : 'border-zinc-800 bg-zinc-950 text-zinc-400'
                }`}
              >
                Type Signature
              </button>
            </div>
            {sigMode === 'draw' && (
              <button
                type="button"
                onClick={clearPad}
                className="inline-flex items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1 text-xs text-zinc-200"
              >
                <Eraser className="h-3.5 w-3.5" />
                Clear Pad
              </button>
            )}
          </div>

          {sigMode === 'draw' ? (
            <div className="rounded-xl bg-white p-2 border border-slate-700 max-w-md">
              <canvas
                ref={canvasRef}
                width={440}
                height={130}
                onPointerDown={onPointerDown}
                onPointerMove={onPointerMove}
                onPointerUp={onPointerUp}
                className="w-full h-32 cursor-crosshair touch-none"
              />
            </div>
          ) : (
            <div className="space-y-2 max-w-md">
              <input
                type="text"
                value={typedName}
                onChange={(e) => setTypedName(e.target.value)}
                className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-white"
              />
              <div className="rounded-xl bg-white px-4 py-4 text-center text-3xl italic font-serif text-slate-900">
                {typedName || 'Signature Preview'}
              </div>
            </div>
          )}
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label className="block text-xs font-medium text-zinc-300 mb-1">Signer Name</label>
            <input
              type="text"
              value={signerName}
              onChange={(e) => setSignerName(e.target.value)}
              className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-white"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-zinc-300 mb-1">Signer Email</label>
            <input
              type="email"
              value={signerEmail}
              onChange={(e) => setSignerEmail(e.target.value)}
              className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-white"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-zinc-300 mb-1">Reason</label>
            <input
              type="text"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-white"
            />
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-4">
          <div>
            <label className="block text-xs font-medium text-zinc-300 mb-1">
              Target Page (1–{active?.pageCount ?? 1})
            </label>
            <input
              type="number"
              min={1}
              max={active?.pageCount ?? 99}
              value={pageNum}
              onChange={(e) => setPageNum(Math.max(1, Number(e.target.value) || 1))}
              className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-white"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-zinc-300 mb-1">
              Horizontal ({xPercent}%)
            </label>
            <input
              type="range"
              min={5}
              max={80}
              value={xPercent}
              onChange={(e) => setXPercent(Number(e.target.value))}
              className="w-full accent-blue-500"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-zinc-300 mb-1">
              Vertical from Top ({yPercent}%)
            </label>
            <input
              type="range"
              min={5}
              max={90}
              value={yPercent}
              onChange={(e) => setYPercent(Number(e.target.value))}
              className="w-full accent-blue-500"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-zinc-300 mb-1">
              Width ({widthPt} pt)
            </label>
            <input
              type="range"
              min={70}
              max={240}
              value={widthPt}
              onChange={(e) => setWidthPt(Number(e.target.value))}
              className="w-full accent-blue-500"
            />
          </div>
        </div>

        <label className="flex items-center gap-2 text-sm text-zinc-300 cursor-pointer">
          <input
            type="checkbox"
            checked={includeCert || level === 'AES'}
            disabled={level === 'AES'}
            onChange={(e) => setIncludeCert(e.target.checked)}
          />
          Append signed SHA-256 Certificate &amp; Audit Trail page
        </label>

        {error && (
          <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
            {error}
          </div>
        )}

        <button
          type="button"
          disabled={processing || !active}
          onClick={handleSign}
          className="inline-flex items-center gap-2 rounded-xl bg-zinc-100 px-5 py-2.5 text-xs font-semibold text-zinc-950 hover:bg-white disabled:opacity-40"
        >
          {processing ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Signing PDF...
            </>
          ) : (
            <>
              <PenTool className="h-4 w-4" />
              Sign PDF ({level})
            </>
          )}
        </button>
      </div>

      <ResultsPanel artifacts={results} zipBaseName="signed_bundle.zip" onReset={() => setResults([])} />
    </div>
  );
};
