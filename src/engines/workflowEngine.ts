import { ProcessedArtifact } from '../types/tools';
import { generateId } from '../utils/fileHelpers';
import {
  compressImageBytes,
  convertImageBytes,
  resizeImageBytes,
  rotateImageBytes,
  watermarkImageBytes,
  WatermarkGridPosition,
} from './imageEngine';
import {
  addPageNumbers,
  addPdfWatermark,
  imagesToPdf,
  mergePdfs,
  pdfToImages,
  rotatePdf,
} from './pdfEngine';

export type WorkflowMediaType = 'pdf' | 'image';

export type WorkflowStep =
  | {
      id: string;
      kind: 'resize-image';
      config: { percentage: number; doNotEnlarge: boolean };
    }
  | {
      id: string;
      kind: 'rotate-image';
      config: {
        degrees: 90 | 180 | 270;
        orientationFilter: 'all' | 'landscape-only' | 'portrait-only';
      };
    }
  | {
      id: string;
      kind: 'watermark-image';
      config: {
        text: string;
        fontSize: number;
        opacity: number;
        colorHex: string;
        position: WatermarkGridPosition;
      };
    }
  | {
      id: string;
      kind: 'compress-image';
      config: { quality: number };
    }
  | {
      id: string;
      kind: 'convert-image';
      config: { targetFormat: 'image/jpeg' | 'image/png' | 'image/webp'; quality: number };
    }
  | {
      id: string;
      kind: 'images-to-pdf';
      config: {
        pageSize: 'fit' | 'a4' | 'letter';
        orientation: 'portrait' | 'landscape' | 'auto';
        margin: number;
      };
    }
  | {
      id: string;
      kind: 'merge-pdf';
      config: { outputName: string };
    }
  | {
      id: string;
      kind: 'rotate-pdf';
      config: { degrees: 90 | 180 | 270 };
    }
  | {
      id: string;
      kind: 'add-page-numbers';
      config: {
        position: 'bottom-center' | 'bottom-right' | 'bottom-left' | 'top-center';
        startNumber: number;
        fontSize: number;
      };
    }
  | {
      id: string;
      kind: 'watermark-pdf';
      config: {
        text: string;
        opacity: number;
        fontSize: number;
        angle: number;
        colorHex: string;
        position: 'center' | 'tiled';
      };
    }
  | {
      id: string;
      kind: 'pdf-to-jpg';
      config: { scale: number; quality: number };
    };

export interface WorkflowPreset {
  id: string;
  name: string;
  description: string;
  inputType: WorkflowMediaType;
  steps: WorkflowStep[];
}

export interface WorkflowStepMeta {
  kind: WorkflowStep['kind'];
  label: string;
  inputType: WorkflowMediaType;
  outputType: WorkflowMediaType;
  description: string;
}

export const WORKFLOW_STEP_CATALOG: WorkflowStepMeta[] = [
  {
    kind: 'resize-image',
    label: 'Resize Images',
    inputType: 'image',
    outputType: 'image',
    description: 'Scale all images by percentage.',
  },
  {
    kind: 'rotate-image',
    label: 'Rotate Images',
    inputType: 'image',
    outputType: 'image',
    description: 'Rotate images with optional orientation filter.',
  },
  {
    kind: 'watermark-image',
    label: 'Watermark Images',
    inputType: 'image',
    outputType: 'image',
    description: 'Stamp a text watermark onto every image.',
  },
  {
    kind: 'compress-image',
    label: 'Compress Images',
    inputType: 'image',
    outputType: 'image',
    description: 'Optimize image size with quality setting.',
  },
  {
    kind: 'convert-image',
    label: 'Convert Image Format',
    inputType: 'image',
    outputType: 'image',
    description: 'Convert images to JPG, PNG, or WEBP.',
  },
  {
    kind: 'images-to-pdf',
    label: 'Convert Images to PDF',
    inputType: 'image',
    outputType: 'pdf',
    description: 'Combine the image stream into a single PDF document.',
  },
  {
    kind: 'merge-pdf',
    label: 'Merge PDFs',
    inputType: 'pdf',
    outputType: 'pdf',
    description: 'Combine multiple PDFs into a single document.',
  },
  {
    kind: 'rotate-pdf',
    label: 'Rotate PDF',
    inputType: 'pdf',
    outputType: 'pdf',
    description: 'Rotate all pages of each PDF clockwise.',
  },
  {
    kind: 'add-page-numbers',
    label: 'Add Page Numbers',
    inputType: 'pdf',
    outputType: 'pdf',
    description: 'Insert sequential page numbers on every page.',
  },
  {
    kind: 'watermark-pdf',
    label: 'Watermark PDF',
    inputType: 'pdf',
    outputType: 'pdf',
    description: 'Stamp a diagonal or tiled text watermark onto PDF pages.',
  },
  {
    kind: 'pdf-to-jpg',
    label: 'PDF to JPG',
    inputType: 'pdf',
    outputType: 'image',
    description: 'Render PDF pages out as JPG images.',
  },
];

export function getStepMeta(kind: WorkflowStep['kind']): WorkflowStepMeta {
  const found = WORKFLOW_STEP_CATALOG.find((s) => s.kind === kind);
  if (!found) throw new Error(`Unknown workflow step: ${kind}`);
  return found;
}

export function createDefaultStep(kind: WorkflowStep['kind']): WorkflowStep {
  const id = generateId('step');
  switch (kind) {
    case 'resize-image':
      return { id, kind, config: { percentage: 50, doNotEnlarge: true } };
    case 'rotate-image':
      return { id, kind, config: { degrees: 90, orientationFilter: 'all' } };
    case 'watermark-image':
      return {
        id,
        kind,
        config: {
          text: 'FormatFlow',
          fontSize: 32,
          opacity: 0.45,
          colorHex: '#ffffff',
          position: 'bottom-right',
        },
      };
    case 'compress-image':
      return { id, kind, config: { quality: 0.78 } };
    case 'convert-image':
      return { id, kind, config: { targetFormat: 'image/jpeg', quality: 0.85 } };
    case 'images-to-pdf':
      return { id, kind, config: { pageSize: 'a4', orientation: 'auto', margin: 24 } };
    case 'merge-pdf':
      return { id, kind, config: { outputName: 'workflow_merged.pdf' } };
    case 'rotate-pdf':
      return { id, kind, config: { degrees: 90 } };
    case 'add-page-numbers':
      return {
        id,
        kind,
        config: { position: 'bottom-center', startNumber: 1, fontSize: 11 },
      };
    case 'watermark-pdf':
      return {
        id,
        kind,
        config: {
          text: 'CONFIDENTIAL',
          opacity: 0.25,
          fontSize: 42,
          angle: 35,
          colorHex: '#4f46e5',
          position: 'center',
        },
      };
    case 'pdf-to-jpg':
      return { id, kind, config: { scale: 1.5, quality: 0.9 } };
  }
}

export function getPipelineOutputType(
  initialType: WorkflowMediaType,
  steps: WorkflowStep[]
): WorkflowMediaType {
  let current = initialType;
  for (const step of steps) {
    current = getStepMeta(step.kind).outputType;
  }
  return current;
}

export interface WorkflowValidationResult {
  valid: boolean;
  error?: string;
  finalOutputType: WorkflowMediaType;
}

export function validateWorkflowPipeline(
  initialType: WorkflowMediaType,
  steps: WorkflowStep[]
): WorkflowValidationResult {
  if (steps.length === 0) {
    return {
      valid: false,
      error: 'Add at least one processing step to your workflow.',
      finalOutputType: initialType,
    };
  }

  let currentType: WorkflowMediaType = initialType;
  for (let i = 0; i < steps.length; i++) {
    const meta = getStepMeta(steps[i].kind);
    if (meta.inputType !== currentType) {
      return {
        valid: false,
        error: `Step ${i + 1} (${meta.label}) requires ${meta.inputType.toUpperCase()} input, but the previous step outputs ${currentType.toUpperCase()}.`,
        finalOutputType: currentType,
      };
    }
    currentType = meta.outputType;
  }

  return { valid: true, finalOutputType: currentType };
}

export const DEFAULT_WORKFLOW_PRESETS: WorkflowPreset[] = [
  {
    id: 'preset_img_to_pdf_pack',
    name: 'Images → A4 PDF + Numbers + Watermark',
    description: 'Pack photos or scans into an A4 PDF, add page numbers, and stamp a watermark.',
    inputType: 'image',
    steps: [
      {
        id: 'p1_s1',
        kind: 'images-to-pdf',
        config: { pageSize: 'a4', orientation: 'auto', margin: 24 },
      },
      {
        id: 'p1_s2',
        kind: 'add-page-numbers',
        config: { position: 'bottom-center', startNumber: 1, fontSize: 11 },
      },
      {
        id: 'p1_s3',
        kind: 'watermark-pdf',
        config: {
          text: 'FormatFlow',
          opacity: 0.2,
          fontSize: 40,
          angle: 35,
          colorHex: '#6366f1',
          position: 'center',
        },
      },
    ],
  },
  {
    id: 'preset_web_images',
    name: 'Resize 50% → Watermark → Compress JPG',
    description: 'Prepare batch images for the web with consistent sizing, branding, and compression.',
    inputType: 'image',
    steps: [
      { id: 'p2_s1', kind: 'resize-image', config: { percentage: 50, doNotEnlarge: true } },
      {
        id: 'p2_s2',
        kind: 'watermark-image',
        config: {
          text: '© FormatFlow',
          fontSize: 24,
          opacity: 0.55,
          colorHex: '#ffffff',
          position: 'bottom-right',
        },
      },
      { id: 'p2_s3', kind: 'compress-image', config: { quality: 0.78 } },
    ],
  },
  {
    id: 'preset_pdf_merge_brand',
    name: 'Merge PDFs → Page Numbers → Watermark',
    description: 'Combine multiple PDFs into one numbered, watermarked deliverable.',
    inputType: 'pdf',
    steps: [
      { id: 'p3_s1', kind: 'merge-pdf', config: { outputName: 'combined_pack.pdf' } },
      {
        id: 'p3_s2',
        kind: 'add-page-numbers',
        config: { position: 'bottom-right', startNumber: 1, fontSize: 10 },
      },
      {
        id: 'p3_s3',
        kind: 'watermark-pdf',
        config: {
          text: 'DRAFT',
          opacity: 0.22,
          fontSize: 48,
          angle: 35,
          colorHex: '#ef4444',
          position: 'center',
        },
      },
    ],
  },
];

export interface WorkflowItem {
  id: string;
  filename: string;
  mimeType: string;
  data: Uint8Array;
  originalSize: number;
}

export async function runWorkflowPipeline(
  initialType: WorkflowMediaType,
  steps: WorkflowStep[],
  initialItems: WorkflowItem[],
  onStepProgress?: (stepIndex: number, stepLabel: string, itemCount: number) => void
): Promise<ProcessedArtifact[]> {
  const validation = validateWorkflowPipeline(initialType, steps);
  if (!validation.valid) {
    throw new Error(validation.error);
  }
  if (initialItems.length === 0) {
    throw new Error('Upload at least one file to run the workflow.');
  }

  let currentItems: WorkflowItem[] = initialItems;

  for (let i = 0; i < steps.length; i++) {
    const step = steps[i];
    const meta = getStepMeta(step.kind);
    onStepProgress?.(i, meta.label, currentItems.length);

    if (step.kind === 'images-to-pdf') {
      const artifact = await imagesToPdf(
        currentItems.map((item) => ({
          name: item.filename,
          mimeType: item.mimeType,
          data: item.data,
        })),
        {
          pageSize: step.config.pageSize,
          orientation: step.config.orientation,
          margin: step.config.margin,
          outputName: 'workflow_images.pdf',
        }
      );
      currentItems = [
        {
          id: artifact.id,
          filename: artifact.filename,
          mimeType: artifact.mimeType,
          data: artifact.data,
          originalSize: currentItems.reduce((acc, x) => acc + x.originalSize, 0),
        },
      ];
      continue;
    }

    if (step.kind === 'merge-pdf') {
      const artifact = await mergePdfs(
        currentItems.map((item) => ({
          id: item.id,
          name: item.filename,
          data: item.data,
        })),
        step.config.outputName || 'workflow_merged.pdf'
      );
      currentItems = [
        {
          id: artifact.id,
          filename: artifact.filename,
          mimeType: artifact.mimeType,
          data: artifact.data,
          originalSize: currentItems.reduce((acc, x) => acc + x.originalSize, 0),
        },
      ];
      continue;
    }

    const nextItems: WorkflowItem[] = [];
    for (const item of currentItems) {
      let produced: ProcessedArtifact[] = [];

      switch (step.kind) {
        case 'resize-image':
          produced = [
            await resizeImageBytes(item.data, item.filename, item.mimeType, {
              mode: 'percentage',
              percentage: step.config.percentage,
              maintainAspectRatio: true,
              doNotEnlarge: step.config.doNotEnlarge,
            }),
          ];
          break;
        case 'rotate-image':
          produced = [
            await rotateImageBytes(item.data, item.filename, item.mimeType, {
              degrees: step.config.degrees,
              orientationFilter: step.config.orientationFilter,
            }),
          ];
          break;
        case 'watermark-image':
          produced = [
            await watermarkImageBytes(item.data, item.filename, item.mimeType, {
              text: step.config.text,
              fontSize: step.config.fontSize,
              opacity: step.config.opacity,
              colorHex: step.config.colorHex,
              position: step.config.position,
              margin: 24,
            }),
          ];
          break;
        case 'compress-image':
          produced = [
            await compressImageBytes(item.data, item.filename, item.mimeType, {
              quality: step.config.quality,
              outputFormat: 'original',
            }),
          ];
          break;
        case 'convert-image':
          produced = [
            await convertImageBytes(item.data, item.filename, item.mimeType, {
              targetFormat: step.config.targetFormat,
              quality: step.config.quality,
              backgroundHex: '#ffffff',
            }),
          ];
          break;
        case 'rotate-pdf':
          produced = [await rotatePdf(item.data, step.config.degrees, item.filename)];
          break;
        case 'add-page-numbers':
          produced = [
            await addPageNumbers(
              item.data,
              {
                position: step.config.position,
                startNumber: step.config.startNumber,
                fontSize: step.config.fontSize,
                margin: 24,
                format: 'page-of-total',
                colorHex: '#334155',
              },
              item.filename
            ),
          ];
          break;
        case 'watermark-pdf':
          produced = [
            await addPdfWatermark(
              item.data,
              {
                text: step.config.text,
                opacity: step.config.opacity,
                fontSize: step.config.fontSize,
                angle: step.config.angle,
                colorHex: step.config.colorHex,
                position: step.config.position,
              },
              item.filename
            ),
          ];
          break;
        case 'pdf-to-jpg':
          produced = await pdfToImages(item.data, {
            format: 'image/jpeg',
            scale: step.config.scale,
            quality: step.config.quality,
            baseName: item.filename,
          });
          break;
      }

      for (const art of produced) {
        nextItems.push({
          id: art.id,
          filename: art.filename,
          mimeType: art.mimeType,
          data: art.data,
          originalSize: item.originalSize,
        });
      }
    }

    currentItems = nextItems;
  }

  return currentItems.map((item) => ({
    id: item.id,
    filename: item.filename,
    mimeType: item.mimeType,
    data: item.data,
    size: item.data.byteLength,
    originalSize: item.originalSize,
    meta: `Completed ${steps.length} step${steps.length === 1 ? '' : 's'}`,
  }));
}
