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
    <div className="rounded-xl border border-zinc-800 bg-[#111114] overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800/80 px-4 py-2.5">
        <div className="flex items-center gap-2.5 text-xs">
          <span className="font-medium text-zinc-200">
            Queue ({items.length})
          </span>
          <span className="font-mono text-[11px] text-zinc-500 tabular-nums">
            {formatBytes(items.reduce((acc, f) => acc + f.size, 0))}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          {items.length > 1 && onSort && (
            <>
              <button
                type="button"
                onClick={() => onSort('asc')}
                title="Sort A–Z"
                className="inline-flex items-center gap-1 rounded-md border border-zinc-800 bg-zinc-950 px-2 py-1 text-[11px] font-medium text-zinc-300 hover:border-zinc-700 hover:text-white"
              >
                <ArrowDownAZ className="h-3.5 w-3.5" />
                A–Z
              </button>
              <button
                type="button"
                onClick={() => onSort('desc')}
                title="Sort Z–A"
                className="inline-flex items-center gap-1 rounded-md border border-zinc-800 bg-zinc-950 px-2 py-1 text-[11px] font-medium text-zinc-300 hover:border-zinc-700 hover:text-white"
              >
                <ArrowUpZA className="h-3.5 w-3.5" />
                Z–A
              </button>
            </>
          )}
          <button
            type="button"
            onClick={onClearAll}
            className="inline-flex items-center gap-1 rounded-md border border-zinc-800 bg-zinc-950 px-2 py-1 text-[11px] font-medium text-zinc-400 hover:border-rose-500/40 hover:text-rose-300"
          >
            <Trash2 className="h-3 w-3" />
            Clear
          </button>
        </div>
      </div>

      <ul className="divide-y divide-zinc-800/70 max-h-72 overflow-y-auto">
        {items.map((item, idx) => {
          const isPdf = item.type === 'application/pdf' || item.name.toLowerCase().endsWith('.pdf');
          return (
            <li
              key={item.id}
              className="flex items-center justify-between gap-3 px-4 py-2.5 hover:bg-zinc-900/40"
            >
              <div className="flex min-w-0 items-center gap-3">
                {item.previewUrl ? (
                  <img
                    src={item.previewUrl}
                    alt={item.name}
                    className="h-9 w-9 shrink-0 rounded-md object-cover border border-zinc-800"
                  />
                ) : (
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-zinc-800 bg-zinc-950 text-zinc-400">
                    {isPdf ? (
                      <FileText className="h-4 w-4 text-rose-400" />
                    ) : (
                      <ImageIcon className="h-4 w-4 text-blue-400" />
                    )}
                  </div>
                )}

                <div className="min-w-0">
                  <p className="truncate text-xs font-medium text-zinc-100">{item.name}</p>
                  <p className="font-mono text-[11px] text-zinc-500 tabular-nums">
                    {formatBytes(item.size)}
                    {item.pageCount !== undefined && ` · ${item.pageCount}p`}
                    {item.width !== undefined &&
                      item.height !== undefined &&
                      ` · ${item.width}×${item.height}`}
                  </p>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-0.5">
                {allowReorder && onMove && items.length > 1 && (
                  <>
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => onMove(idx, idx - 1)}
                      title="Move up"
                      className="rounded p-1.5 text-zinc-500 hover:bg-zinc-800 hover:text-zinc-200 disabled:opacity-25 disabled:pointer-events-none"
                    >
                      <ChevronUp className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === items.length - 1}
                      onClick={() => onMove(idx, idx + 1)}
                      title="Move down"
                      className="rounded p-1.5 text-zinc-500 hover:bg-zinc-800 hover:text-zinc-200 disabled:opacity-25 disabled:pointer-events-none"
                    >
                      <ChevronDown className="h-3.5 w-3.5" />
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={() => onRemove(item.id)}
                  title="Remove file"
                  className="rounded p-1.5 text-zinc-500 hover:bg-zinc-800 hover:text-rose-300"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
};
