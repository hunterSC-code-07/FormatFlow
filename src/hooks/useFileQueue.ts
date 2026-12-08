import { useCallback, useEffect, useRef, useState } from 'react';
import { getPdfPageCount } from '../engines/pdfEngine';
import { readImageDimensions } from '../engines/imageEngine';
import { UploadedFileItem } from '../types/tools';
import {
  generateId,
  readFileAsUint8Array,
  reorderArray,
  sortUploadedFiles,
} from '../utils/fileHelpers';

export function useFileQueue(multiple: boolean) {
  const [items, setItems] = useState<UploadedFileItem[]>([]);
  const previewUrlsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    const urls = previewUrlsRef.current;
    return () => {
      urls.forEach((url) => URL.revokeObjectURL(url));
      urls.clear();
    };
  }, []);

  const addFiles = useCallback(
    async (files: File[]) => {
      const targetFiles = multiple ? files : files.slice(0, 1);
      const enriched: UploadedFileItem[] = [];

      for (const file of targetFiles) {
        const isPdf =
          file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
        const isImg =
          file.type.startsWith('image/') ||
          /\.(jpg|jpeg|png|webp|gif|svg|bmp)$/i.test(file.name);

        let pageCount: number | undefined;
        let width: number | undefined;
        let height: number | undefined;
        let previewUrl: string | undefined;

        try {
          if (isPdf) {
            const bytes = await readFileAsUint8Array(file);
            pageCount = await getPdfPageCount(bytes);
          } else if (isImg) {
            const dims = await readImageDimensions(file);
            width = dims.width;
            height = dims.height;
            previewUrl = dims.previewUrl;
            previewUrlsRef.current.add(previewUrl);
          }
        } catch {
          // Keep item in queue even if optional preview metadata fails
        }

        enriched.push({
          id: generateId('file'),
          file,
          name: file.name,
          size: file.size,
          type: file.type,
          previewUrl,
          pageCount,
          width,
          height,
        });
      }

      setItems((prev) => {
        if (!multiple) {
          prev.forEach((p) => {
            if (p.previewUrl) {
              URL.revokeObjectURL(p.previewUrl);
              previewUrlsRef.current.delete(p.previewUrl);
            }
          });
          return enriched;
        }
        return [...prev, ...enriched];
      });
    },
    [multiple]
  );

  const removeItem = useCallback((id: string) => {
    setItems((prev) => {
      const target = prev.find((i) => i.id === id);
      if (target?.previewUrl) {
        URL.revokeObjectURL(target.previewUrl);
        previewUrlsRef.current.delete(target.previewUrl);
      }
      return prev.filter((i) => i.id !== id);
    });
  }, []);

  const clearAll = useCallback(() => {
    setItems((prev) => {
      prev.forEach((p) => {
        if (p.previewUrl) {
          URL.revokeObjectURL(p.previewUrl);
          previewUrlsRef.current.delete(p.previewUrl);
        }
      });
      return [];
    });
  }, []);

  const sortItems = useCallback((dir: 'asc' | 'desc') => {
    setItems((prev) => sortUploadedFiles(prev, dir));
  }, []);

  const moveItem = useCallback((fromIndex: number, toIndex: number) => {
    setItems((prev) => reorderArray(prev, fromIndex, toIndex));
  }, []);

  return {
    items,
    addFiles,
    removeItem,
    clearAll,
    sortItems,
    moveItem,
  };
}
