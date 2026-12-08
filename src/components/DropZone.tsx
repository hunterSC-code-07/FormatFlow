import React, { useRef, useState } from 'react';
import { UploadCloud, ShieldCheck } from 'lucide-react';

interface DropZoneProps {
  accept: string;
  multiple: boolean;
  label?: string;
  sublabel?: string;
  onFilesSelected: (files: File[]) => void;
}

export const DropZone: React.FC<DropZoneProps> = ({
  accept,
  multiple,
  label = 'Drop files here or click to browse',
  sublabel,
  onFilesSelected,
}) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);

  const handleFiles = (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const files = Array.from(fileList);
    onFilesSelected(multiple ? files : [files[0]]);
  };

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => inputRef.current?.click()}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          inputRef.current?.click();
        }
      }}
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragging(true);
      }}
      onDragLeave={(e) => {
        e.preventDefault();
        setIsDragging(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setIsDragging(false);
        handleFiles(e.dataTransfer.files);
      }}
      className={`group relative cursor-pointer rounded-2xl border-2 border-dashed p-8 text-center transition-all ${
        isDragging
          ? 'border-indigo-400 bg-indigo-500/10 scale-[1.005]'
          : 'border-slate-700 bg-slate-900/50 hover:border-indigo-500/60 hover:bg-slate-900/80'
      }`}
    >
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        multiple={multiple}
        className="hidden"
        onChange={(e) => {
          handleFiles(e.target.files);
          e.target.value = '';
        }}
      />

      <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-indigo-500/15 text-indigo-400 group-hover:bg-indigo-500/25 transition-colors">
        <UploadCloud className="h-7 w-7" />
      </div>

      <p className="text-base font-semibold text-white">{label}</p>
      {sublabel && <p className="mt-1 text-sm text-slate-400">{sublabel}</p>}

      <div className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-slate-800/80 px-3 py-1 text-xs text-slate-300">
        <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
        <span>Processed locally on your device — never uploaded to a server</span>
      </div>
    </div>
  );
};
