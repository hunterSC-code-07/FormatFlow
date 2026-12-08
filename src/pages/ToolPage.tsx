import React from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Cpu, Server, Sparkles } from 'lucide-react';
import { getToolBySlug, TOOL_CATALOG } from '../data/toolCatalog';
import { PdfBatchToolWorkspace } from '../components/tools/PdfBatchToolWorkspace';
import { PdfSplitWorkspace } from '../components/tools/PdfSplitWorkspace';
import { PdfPageGridWorkspace } from '../components/tools/PdfPageGridWorkspace';
import { ImageBatchToolWorkspace } from '../components/tools/ImageBatchToolWorkspace';
import { ImageCropWorkspace } from '../components/tools/ImageCropWorkspace';
import { ImageBlurWorkspace } from '../components/tools/ImageBlurWorkspace';
import { WorkerFileToolWorkspace } from '../components/tools/WorkerFileToolWorkspace';
import { HtmlRenderWorkspace } from '../components/tools/HtmlRenderWorkspace';
import { AiToolWorkspace } from '../components/tools/AiToolWorkspace';
import { PdfFormsWorkspace } from '../components/tools/PdfFormsWorkspace';
import { PdfSignWorkspace } from '../components/tools/PdfSignWorkspace';
import { PdfRedactWorkspace } from '../components/tools/PdfRedactWorkspace';
import { PdfCompareWorkspace } from '../components/tools/PdfCompareWorkspace';
import { PdfMarkdownEditWorkspace } from '../components/tools/PdfMarkdownEditWorkspace';
import { AnimatedGifAndMemeWorkspace } from '../components/tools/AnimatedGifAndMemeWorkspace';
import { ScanToPdfWorkspace } from '../components/tools/ScanToPdfWorkspace';

export const ToolPage: React.FC = () => {
  const { slug } = useParams<{ slug: string }>();
  const tool = slug ? getToolBySlug(slug) : undefined;

  if (!tool) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center space-y-4">
        <h1 className="text-xl font-semibold text-white">Tool Not Found</h1>
        <p className="text-sm text-zinc-400">
          No FormatFlow tool matched <code className="text-zinc-200">/{slug}</code>.
        </p>
        <Link
          to="/"
          className="inline-flex items-center gap-2 rounded-lg bg-zinc-100 px-4 py-2 text-xs font-semibold text-zinc-950"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Directory
        </Link>
      </div>
    );
  }

  const siblingTools = TOOL_CATALOG.filter(
    (t) => t.subCategory === tool.subCategory && t.id !== tool.id
  ).slice(0, 5);

  const renderWorkspace = () => {
    if (tool.availability === 'worker') {
      if (tool.id === 'html-to-pdf' || tool.id === 'html-to-image') {
        return <HtmlRenderWorkspace tool={tool} />;
      }
      return <WorkerFileToolWorkspace tool={tool} />;
    }

    if (tool.availability === 'ai') {
      return <AiToolWorkspace tool={tool} />;
    }

    switch (tool.id) {
      case 'split-pdf':
        return <PdfSplitWorkspace tool={tool} />;
      case 'scan-to-pdf':
        return <ScanToPdfWorkspace tool={tool} />;
      case 'remove-pages':
      case 'extract-pages':
      case 'organize-pdf':
        return <PdfPageGridWorkspace tool={tool} />;
      case 'pdf-forms':
        return <PdfFormsWorkspace tool={tool} />;
      case 'sign-pdf':
        return <PdfSignWorkspace tool={tool} />;
      case 'redact-pdf':
        return <PdfRedactWorkspace tool={tool} />;
      case 'compare-pdf':
        return <PdfCompareWorkspace tool={tool} />;
      case 'pdf-to-markdown':
      case 'crop-pdf':
      case 'edit-pdf':
        return <PdfMarkdownEditWorkspace tool={tool} />;
      case 'animated-gif':
      case 'meme-generator':
        return <AnimatedGifAndMemeWorkspace tool={tool} />;
      case 'merge-pdf':
      case 'rotate-pdf':
      case 'add-page-numbers':
      case 'watermark-pdf':
      case 'jpg-to-pdf':
      case 'pdf-to-jpg':
        return <PdfBatchToolWorkspace tool={tool} />;
      case 'crop-image':
        return <ImageCropWorkspace tool={tool} />;
      case 'blur-face':
        return <ImageBlurWorkspace tool={tool} />;
      default:
        return <ImageBatchToolWorkspace tool={tool} />;
    }
  };

  return (
    <div className="mx-auto max-w-5xl px-4 py-7 sm:px-6 space-y-6">
      {/* Workbench Header */}
      <div className="border-b border-zinc-800/80 pb-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs text-zinc-500">
            <Link to="/" className="inline-flex items-center gap-1 hover:text-zinc-200">
              <ArrowLeft className="h-3.5 w-3.5" />
              Directory
            </Link>
            <span>/</span>
            <span>{tool.subCategory}</span>
            <span>/</span>
            <span className="text-zinc-300 font-medium">{tool.name}</span>
          </div>

          {tool.availability === 'live' && (
            <span className="inline-flex items-center gap-1.5 rounded-md border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-1 font-mono text-[11px] text-emerald-400">
              <Cpu className="h-3.5 w-3.5" />
              BROWSER SANDBOX
            </span>
          )}
          {tool.availability === 'worker' && (
            <span className="inline-flex items-center gap-1.5 rounded-md border border-blue-500/25 bg-blue-500/10 px-2.5 py-1 font-mono text-[11px] text-blue-400">
              <Server className="h-3.5 w-3.5" />
              CLI WORKER :8000
            </span>
          )}
          {tool.availability === 'ai' && (
            <span className="inline-flex items-center gap-1.5 rounded-md border border-amber-500/25 bg-amber-500/10 px-2.5 py-1 font-mono text-[11px] text-amber-300">
              <Sparkles className="h-3.5 w-3.5" />
              AI SERVICE :8001
            </span>
          )}
        </div>

        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-white">{tool.name}</h1>
          <p className="mt-1 text-sm text-zinc-400">{tool.shortDescription}</p>
        </div>

        {siblingTools.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 pt-1">
            <span className="text-[11px] font-mono uppercase tracking-wider text-zinc-600 mr-1">
              Related:
            </span>
            {siblingTools.map((sib) => (
              <Link
                key={sib.id}
                to={`/${sib.slug}`}
                className="rounded-md border border-zinc-800 bg-[#111114] px-2.5 py-1 text-xs text-zinc-400 hover:border-zinc-700 hover:text-zinc-200 transition-colors"
              >
                {sib.name}
              </Link>
            ))}
          </div>
        )}
      </div>

      <div key={tool.id}>{renderWorkspace()}</div>
    </div>
  );
};
