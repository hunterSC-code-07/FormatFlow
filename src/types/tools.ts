export type ToolCategory = 'pdf' | 'image' | 'workflow';

export type ToolAvailability = 'live' | 'worker' | 'ai';

export type PdfSubCategory =
  | 'Organize PDF'
  | 'Optimize PDF'
  | 'Convert to PDF'
  | 'Convert from PDF'
  | 'Edit PDF'
  | 'Security & Signatures'
  | 'AI-Powered PDF';

export type ImageSubCategory =
  | 'Optimize & AI'
  | 'Edit & Create'
  | 'Convert Images';

export interface ToolDefinition {
  id: string;
  slug: string;
  name: string;
  shortDescription: string;
  category: ToolCategory;
  subCategory: string;
  availability: ToolAvailability;
  acceptedMimeTypes: string[];
  acceptedExtensions: string[];
  multiple: boolean;
  accentColor: string;
  badgeText?: string;
}

export interface UploadedFileItem {
  id: string;
  file: File;
  name: string;
  size: number;
  type: string;
  previewUrl?: string;
  pageCount?: number;
  width?: number;
  height?: number;
}

export interface ProcessedArtifact {
  id: string;
  filename: string;
  mimeType: string;
  data: Uint8Array;
  size: number;
  originalSize?: number;
  previewUrl?: string;
  meta?: string;
  serverJobId?: string;
  serverExpiresAt?: number;
}

export interface PdfPageThumbnail {
  id: string;
  sourceFileId: string;
  sourceFileName: string;
  sourcePageIndex: number; // 0-based
  rotation: number; // 0, 90, 180, 270
  dataUrl: string;
  width: number;
  height: number;
}
