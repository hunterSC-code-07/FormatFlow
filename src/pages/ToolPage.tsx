import React from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Server, ShieldCheck, Sparkles } from 'lucide-react';
import { getToolBySlug, TOOL_CATALOG } from '../data/toolCatalog';
import { PdfBatchToolWorkspace } from '../components/tools/PdfBatchToolWorkspace';
import { PdfSplitWorkspace } from '../components/tools/PdfSplitWorkspace';
import { PdfPageGridWorkspace } from '../components/tools/PdfPageGridWorkspace';
import { ImageBatchToolWorkspace } from '../components/tools/ImageBatchToolWorkspace';
import { ImageCropWorkspace } from '../components/tools/ImageCropWorkspace';
import { ImageBlurWorkspace } from '../components/tools/ImageBlurWorkspace';

export const ToolPage: React.FC = () => {
  const { slug } = useParams<{ slug: string }>();
  const tool = slug ? getToolBySlug(slug) : undefined;

  if (!tool) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16 text-center space-y-4">
        <h1 className="text-2xl font-bold text-white">Tool Not Found</h1>
        <p className="text-slate-400">
          No FormatFlow tool matched route <code className="text-indigo-300">/{slug}</code>.
        </p>
        <Link
          to="/"
          className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to All Tools
        </Link>
      </div>
    );
  }

  const renderWorkspace = () => {
    if (tool.availability !== 'live') {
      const liveAlternatives = TOOL_CATALOG.filter(
        (t) => t.availability === 'live' && t.category === tool.category
      ).slice(0, 4);

      return (
        <div className="rounded-3xl border border-slate-800 bg-slate-900/60 p-8 space-y-6">
          <div className="flex items-start gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-indigo-500/15 text-indigo-400">
              {tool.availability === 'phase-2' ? (
                <Server className="h-6 w-6" />
              ) : (
                <Sparkles className="h-6 w-6" />
              )}
            </div>
            <div>
              <span className="inline-block rounded-full bg-slate-800 px-3 py-0.5 text-xs font-medium text-indigo-300 border border-slate-700 mb-2">
                {tool.availability === 'phase-2'
                  ? 'Scheduled for Phase 2 · Backend Worker'
                  : 'Scheduled for Phase 3 · Python AI Service'}
              </span>
              <h2 className="text-xl font-bold text-white">{tool.name} Architecture Preview</h2>
              <p className="mt-2 text-sm text-slate-300 leading-relaxed max-w-2xl">
                {tool.shortDescription} In FormatFlow&apos;s hybrid architecture, this capability
                runs in a dedicated containerized worker rather than purely inside the browser
                sandbox so heavy formats and GPU models run reliably at scale.
              </p>
            </div>
          </div>

          <div className="border-t border-slate-800 pt-5">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-3">
              Try Live Local Tools Now
            </p>
            <div className="flex flex-wrap gap-2">
              {liveAlternatives.map((alt) => (
                <Link
                  key={alt.id}
                  to={`/${alt.slug}`}
                  className="rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2 text-xs font-medium text-slate-200 hover:border-indigo-500 hover:text-white"
                >
                  {alt.name}
                </Link>
              ))}
            </div>
          </div>
        </div>
      );
    }

    switch (tool.id) {
      case 'split-pdf':
        return <PdfSplitWorkspace tool={tool} />;
      case 'remove-pages':
      case 'extract-pages':
      case 'organize-pdf':
        return <PdfPageGridWorkspace tool={tool} />;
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
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400 hover:text-white mb-2"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            All FormatFlow Tools
          </Link>
          <h1 className="text-2xl font-bold text-white sm:text-3xl">{tool.name}</h1>
          <p className="mt-1 text-sm text-slate-400">{tool.shortDescription}</p>
        </div>

        {tool.availability === 'live' && (
          <div className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-medium text-emerald-300">
            <ShieldCheck className="h-4 w-4" />
            Local Browser Engine
          </div>
        )}
      </div>

      {renderWorkspace()}
    </div>
  );
};
