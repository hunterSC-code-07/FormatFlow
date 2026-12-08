import React from 'react';
import {
  ArrowDownAZ,
  ArrowUpZA,
  ChevronDown,
  ChevronUp,
  FileText,
  Image as ImageIcon,
  Trash2,
  X,
} from 'lucide-react';
import { UploadedFileItem } from '../types/tools';
import { formatBytes } from '../utils/fileHelpers';

interface FileQueueListProps {
  items: UploadedFileItem[];
  allowReorder?: boolean;
  onSort?: (dir: 'asc' | 'desc') => void;
  onMove?: (fromIndex: number, toIndex: number) => void;
  onRemove: (id: string) => void;
  onClearAll: () => void;
}

export const FileQueueList: React.FC<FileQueueListProps> = ({
  items,
  allowReorder = true,
  onSort,
  onMove,
  onRemove,
  onClearAll,
}) => {
  if (items.length === 0) return null;

  return (
    <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="text-sm font-semibold text-white">
            Input Queue ({items.length} {items.length === 1 ? 'file' : 'files'})
          </span>
          <span className="text-xs text-slate-400">
            Total {formatBytes(items.reduce((acc, f) => acc + f.size, 0))}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          {items.length > 1 && onSort && (
            <>
              <button
                type="button"
                onClick={() => onSort('asc')}
                title="Sort A–Z"
                className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1 text-xs font-medium text-slate-300 hover:bg-slate-700 hover:text-white"
              >
                <ArrowDownAZ className="h-3.5 w-3.5" />
                A–Z
              </button>
              <button
                type="button"
                onClick={() => onSort('desc')}
                title="Sort Z–A"
                className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1 text-xs font-medium text-slate-300 hover:bg-slate-700 hover:text-white"
              >
                <ArrowUpZA className="h-3.5 w-3.5" />
                Z–A
              </button>
            </>
          )}
          <button
            type="button"
            onClick={onClearAll}
            className="inline-flex items-center gap-1 rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 py-1 text-xs font-medium text-rose-300 hover:bg-rose-500/20"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Clear
          </button>
        </div>
      </div>

      <ul className="space-y-2 max-h-80 overflow-y-auto pr-1">
        {items.map((item, idx) => {
          const isPdf = item.type === 'application/pdf' || item.name.toLowerCase().endsWith('.pdf');
          return (
            <li
              key={item.id}
              className="flex items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-950/70 px-3 py-2"
            >
              <div className="flex min-w-0 items-center gap-3">
                {item.previewUrl ? (
                  <img
                    src={item.previewUrl}
                    alt={item.name}
                    className="h-10 w-10 shrink-0 rounded-lg object-cover border border-slate-700"
                  />
                ) : (
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-slate-800 text-slate-300">
                    {isPdf ? (
                      <FileText className="h-5 w-5 text-rose-400" />
                    ) : (
                      <ImageIcon className="h-5 w-5 text-indigo-400" />
                    )}
                  </div>
                )}

                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-slate-100">{item.name}</p>
                  <p className="text-xs text-slate-400">
                    {formatBytes(item.size)}
                    {item.pageCount !== undefined && ` · ${item.pageCount} pages`}
                    {item.width !== undefined &&
                      item.height !== undefined &&
                      ` · ${item.width} × ${item.height} px`}
                  </p>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-1">
                {allowReorder && onMove && items.length > 1 && (
                  <>
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => onMove(idx, idx - 1)}
                      title="Move up"
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white disabled:opacity-30 disabled:pointer-events-none"
                    >
                      <ChevronUp className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === items.length - 1}
                      onClick={() => onMove(idx, idx + 1)}
                      title="Move down"
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white disabled:opacity-30 disabled:pointer-events-none"
                    >
                      <ChevronDown className="h-4 w-4" />
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={() => onRemove(item.id)}
                  title="Remove file"
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-500/15 hover:text-rose-300"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
};
