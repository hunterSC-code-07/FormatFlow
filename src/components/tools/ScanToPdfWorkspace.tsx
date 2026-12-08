import React, { useEffect, useRef, useState } from 'react';
import { Camera, FilePlus2, Loader2, Trash2 } from 'lucide-react';
import { imagesToPdf } from '../../engines/pdfEngine';
import { ProcessedArtifact, ToolDefinition } from '../../types/tools';
import { generateId, readFileAsUint8Array } from '../../utils/fileHelpers';
import { ResultsPanel } from '../ResultsPanel';

interface ScanPageItem {
  id: string;
  name: string;
  data: Uint8Array;
  previewUrl: string;
}

interface ScanToPdfWorkspaceProps {
  tool: ToolDefinition;
}

export const ScanToPdfWorkspace: React.FC<ScanToPdfWorkspaceProps> = ({ tool }) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const captureInputRef = useRef<HTMLInputElement>(null);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [scans, setScans] = useState<ScanPageItem[]>([]);
  const [scanFilter, setScanFilter] = useState(true);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [results, setResults] = useState<ProcessedArtifact[]>([]);

  useEffect(() => {
    return () => {
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [stream]);

  useEffect(() => {
    if (videoRef.current && stream) {
      videoRef.current.srcObject = stream;
    }
  }, [stream]);

  const startCamera = async () => {
    setError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setError('Camera API unavailable in this browser. Use "Capture / Upload Photo" below.');
      return;
    }
    try {
      const s = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
      });
      setStream(s);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Camera permission denied. Upload photos below.'
      );
    }
  };

  const stopCamera = () => {
    stream?.getTracks().forEach((t) => t.stop());
    setStream(null);
  };

  const snapFromCamera = async () => {
    const video = videoRef.current;
    if (!video) return;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth || 1280;
    canvas.height = video.videoHeight || 720;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    if (scanFilter) {
      ctx.filter = 'grayscale(100%) contrast(135%) brightness(106%)';
    }
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), 'image/jpeg', 0.92)
    );
    if (!blob) return;
    const data = new Uint8Array(await blob.arrayBuffer());
    setScans((prev) => [
      ...prev,
      {
        id: generateId('scan'),
        name: `scan_${prev.length + 1}.jpg`,
        data,
        previewUrl: URL.createObjectURL(blob),
      },
    ]);
  };

  const handleFileCapture = async (files: FileList | null) => {
    if (!files) return;
    const next: ScanPageItem[] = [];
    for (const file of Array.from(files)) {
      const data = await readFileAsUint8Array(file);
      next.push({
        id: generateId('scan'),
        name: file.name,
        data,
        previewUrl: URL.createObjectURL(file),
      });
    }
    setScans((prev) => [...prev, ...next]);
  };

  const handleBuildPdf = async () => {
    if (scans.length === 0) return;
    setProcessing(true);
    setError(null);
    setResults([]);
    try {
      const pdf = await imagesToPdf(
        scans.map((s) => ({ name: s.name, mimeType: 'image/jpeg', data: s.data })),
        {
          pageSize: 'a4',
          orientation: 'auto',
          margin: 18,
          outputName: 'formatflow_scanned.pdf',
        }
      );
      setResults([pdf]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to build scanned PDF.');
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-zinc-800 bg-[#111114] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-white">Mobile / Camera Document Scanner</h3>
            <p className="text-xs text-zinc-400">{tool.shortDescription}</p>
          </div>
          <label className="flex items-center gap-2 text-xs text-zinc-300 cursor-pointer">
            <input
              type="checkbox"
              checked={scanFilter}
              onChange={(e) => setScanFilter(e.target.checked)}
            />
            High-contrast B&amp;W scan filter
          </label>
        </div>

        <div className="flex flex-wrap gap-2">
          {!stream ? (
            <button
              type="button"
              onClick={startCamera}
              className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-100 px-4 py-2 text-xs font-semibold text-zinc-950 hover:bg-white"
            >
              <Camera className="h-3.5 w-3.5" />
              Open Camera
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={snapFromCamera}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-4 py-2 text-xs font-semibold text-zinc-950 hover:bg-emerald-400"
              >
                <Camera className="h-3.5 w-3.5" />
                Capture Page
              </button>
              <button
                type="button"
                onClick={stopCamera}
                className="rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-zinc-300"
              >
                Stop Camera
              </button>
            </>
          )}

          <button
            type="button"
            onClick={() => captureInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-950 px-3.5 py-2 text-xs text-zinc-200 hover:border-zinc-700"
          >
            <FilePlus2 className="h-3.5 w-3.5" />
            Capture / Upload Photo
          </button>
          <input
            ref={captureInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            multiple
            className="hidden"
            onChange={(e) => {
              void handleFileCapture(e.target.files);
              e.target.value = '';
            }}
          />
        </div>

        {stream && (
          <div className="overflow-hidden rounded-xl border border-zinc-800 bg-black">
            <video ref={videoRef} autoPlay playsInline className="mx-auto max-h-80" />
          </div>
        )}

        {error && (
          <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs text-rose-200">
            {error}
          </div>
        )}
      </div>

      {scans.length > 0 && (
        <div className="rounded-xl border border-zinc-800 bg-[#111114] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold text-white">
              Scanned Pages ({scans.length})
            </h3>
            <button
              type="button"
              onClick={() => {
                scans.forEach((s) => URL.revokeObjectURL(s.previewUrl));
                setScans([]);
              }}
              className="text-xs text-rose-300"
            >
              Clear All
            </button>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {scans.map((s, idx) => (
              <div key={s.id} className="relative rounded-lg border border-zinc-800 bg-zinc-950 p-2">
                <img
                  src={s.previewUrl}
                  alt={s.name}
                  className="h-36 w-full rounded object-cover"
                />
                <div className="mt-1.5 flex items-center justify-between text-[11px] text-zinc-400">
                  <span>Page {idx + 1}</span>
                  <button
                    type="button"
                    onClick={() => {
                      URL.revokeObjectURL(s.previewUrl);
                      setScans((prev) => prev.filter((x) => x.id !== s.id));
                    }}
                    className="text-zinc-500 hover:text-rose-300"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          <button
            type="button"
            disabled={processing}
            onClick={handleBuildPdf}
            className="inline-flex items-center gap-2 rounded-xl bg-zinc-100 px-5 py-2.5 text-xs font-semibold text-zinc-950 hover:bg-white"
          >
            {processing ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Creating PDF...
              </>
            ) : (
              <>Build Scanned PDF ({scans.length} page{scans.length === 1 ? '' : 's'})</>
            )}
          </button>
        </div>
      )}

      <ResultsPanel artifacts={results} onReset={() => setResults([])} />
    </div>
  );
};
