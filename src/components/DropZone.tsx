import React, { useRef, useState } from 'react';
import { Upload } from 'lucide-react';
import { CloudImportBar } from './CloudImportExport';

interface DropZoneProps {
  accept: string;
  multiple: boolean;
  label?: string;
  sublabel?: string;
  enableCloudImport?: boolean;
  onFilesSelected: (files: File[]) => void;
}

export const DropZone: React.FC<DropZoneProps> = ({
  accept,
  multiple,
  label = 'Drop files here or click to browse',
  sublabel,
  enableCloudImport = true,
  onFilesSelected,
}) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);

  const handleFiles = (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const files = Array.from(fileList);
    onFilesSelected(multiple ? files : [files[0]]);
  };

  const extensions = accept
    .split(',')
    .map((s) => s.trim())
    .filter((s) => s.startsWith('.'));

  return (
    <div className="space-y-2">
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
        className={`group studio-dot-grid relative cursor-pointer rounded-xl border px-6 py-9 text-center transition-colors ${
          isDragging
            ? 'border-blue-500 bg-blue-500/10'
            : 'border-dashed border-zinc-700/80 hover:border-zinc-500'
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

        <div className="mx-auto mb-3 flex h-10 w-10 items-center justify-center rounded-lg border border-zinc-700 bg-zinc-900 text-zinc-300 group-hover:border-zinc-500 group-hover:text-white transition-colors">
          <Upload className="h-4 w-4" />
        </div>

        <p className="text-sm font-medium text-zinc-100">{label}</p>
        {sublabel && <p className="mt-1 text-xs text-zinc-500">{sublabel}</p>}

        {extensions.length > 0 && (
          <div className="mt-3 flex flex-wrap justify-center gap-1">
            {extensions.slice(0, 6).map((ext) => (
              <span
                key={ext}
                className="rounded border border-zinc-800 bg-zinc-950/90 px-1.5 py-0.5 font-mono text-[10px] uppercase text-zinc-400"
              >
                {ext.replace('.', '')}
              </span>
            ))}
          </div>
        )}
      </div>

      {enableCloudImport && (
        <CloudImportBar
          multiple={multiple}
          extensions={extensions}
          onFilesImported={(files) => onFilesSelected(multiple ? files : [files[0]])}
        />
      )}
    </div>
  );
};
