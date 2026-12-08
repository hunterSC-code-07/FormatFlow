import React, { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  ArrowRight,
  Cpu,
  FileText,
  Image as ImageIcon,
  Layers,
  Search,
  Server,
  ShieldCheck,
  Sparkles,
  Workflow,
} from 'lucide-react';
import { TOOL_CATALOG } from '../data/toolCatalog';
import { ToolDefinition } from '../types/tools';

export const HomePage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialCategory = searchParams.get('category') || 'all';
  const [query, setQuery] = useState('');

  const filteredTools = useMemo(() => {
    const q = query.trim().toLowerCase();
    return TOOL_CATALOG.filter((tool) => {
      if (initialCategory === 'live' && tool.availability !== 'live') return false;
      if (initialCategory === 'pdf' && tool.category !== 'pdf') return false;
      if (initialCategory === 'image' && tool.category !== 'image') return false;
      if (initialCategory === 'workflow' && tool.category !== 'workflow') return false;
      if (initialCategory === 'roadmap' && tool.availability === 'live') return false;

      if (!q) return true;
      return (
        tool.name.toLowerCase().includes(q) ||
        tool.shortDescription.toLowerCase().includes(q) ||
        tool.subCategory.toLowerCase().includes(q)
      );
    });
  }, [initialCategory, query]);

  const liveTools = filteredTools.filter((t) => t.availability === 'live');
  const roadmapTools = filteredTools.filter((t) => t.availability !== 'live');

  const setCategory = (cat: string) => {
    if (cat === 'all') {
      setSearchParams({});
    } else {
      setSearchParams({ category: cat });
    }
  };

  const renderToolCard = (tool: ToolDefinition) => {
    const isLive = tool.availability === 'live';
    const categoryIcon =
      tool.category === 'workflow' ? (
        <Workflow className="h-5 w-5 text-violet-400" />
      ) : tool.category === 'pdf' ? (
        <FileText className="h-5 w-5 text-rose-400" />
      ) : (
        <ImageIcon className="h-5 w-5 text-indigo-400" />
      );

    return (
      <Link
        key={tool.id}
        to={`/${tool.slug}`}
        className={`group flex flex-col justify-between rounded-2xl border p-5 transition-all ${
          isLive
            ? 'border-slate-800 bg-slate-900/70 hover:border-indigo-500/60 hover:bg-slate-900 hover:-translate-y-0.5'
            : 'border-slate-800/60 bg-slate-900/30 opacity-85 hover:opacity-100 hover:border-slate-700'
        }`}
      >
        <div>
          <div className="mb-3 flex items-center justify-between gap-2">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-800/90 border border-slate-700/70">
              {categoryIcon}
            </div>
            {isLive ? (
              <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-300 border border-emerald-500/25">
                {tool.badgeText ?? 'Local'}
              </span>
            ) : (
              <span className="rounded-full bg-slate-800 px-2.5 py-0.5 text-[11px] font-medium text-slate-400 border border-slate-700">
                {tool.availability === 'phase-2' ? 'Phase 2 · Worker' : 'Phase 3 · AI'}
              </span>
            )}
          </div>

          <h3 className="text-base font-semibold text-white group-hover:text-indigo-200 transition-colors">
            {tool.name}
          </h3>
          <p className="mt-1.5 text-sm text-slate-400 leading-relaxed">{tool.shortDescription}</p>
        </div>

        <div className="mt-4 flex items-center justify-between pt-3 border-t border-slate-800/70 text-xs">
          <span className="text-slate-500">{tool.subCategory}</span>
          <span className="inline-flex items-center gap-1 font-medium text-indigo-400 group-hover:translate-x-0.5 transition-transform">
            {isLive ? 'Open Tool' : 'Preview Spec'}
            <ArrowRight className="h-3.5 w-3.5" />
          </span>
        </div>
      </Link>
    );
  };

  const liveCount = TOOL_CATALOG.filter((t) => t.availability === 'live').length;

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 space-y-12">
      {/* Hero */}
      <section className="relative overflow-hidden rounded-3xl border border-slate-800 bg-gradient-to-br from-slate-900 via-slate-950 to-indigo-950/40 p-8 sm:p-10">
        <div className="max-w-3xl space-y-4">
          <div className="inline-flex items-center gap-2 rounded-full border border-indigo-500/30 bg-indigo-500/10 px-3.5 py-1 text-xs font-medium text-indigo-300">
            <ShieldCheck className="h-4 w-4 text-emerald-400" />
            <span>Phase 1 MVP · {liveCount} Local-First Tools Live in Your Browser</span>
          </div>

          <h1 className="text-3xl font-extrabold tracking-tight text-white sm:text-5xl">
            Every PDF &amp; Image Tool.{' '}
            <span className="bg-gradient-to-r from-indigo-400 via-violet-400 to-rose-400 bg-clip-text text-transparent">
              One Unified Flow.
            </span>
          </h1>

          <p className="text-base text-slate-300 sm:text-lg leading-relaxed">
            FormatFlow combines iLovePDF and iLoveIMG capabilities into one privacy-first
            workspace. Merge, split, organize, compress, resize, crop, watermark, or chain steps
            into reusable automated workflows — zero server uploads required.
          </p>

          <div className="flex flex-wrap gap-3 pt-2">
            <Link
              to="/workflows"
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-5 py-3 text-sm font-semibold text-white shadow-lg shadow-indigo-500/25 hover:from-indigo-500 hover:to-violet-500"
            >
              <Workflow className="h-4 w-4" />
              Launch Custom Workflows
            </Link>
            <Link
              to="/merge-pdf"
              className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-900/80 px-5 py-3 text-sm font-semibold text-slate-200 hover:bg-slate-800"
            >
              <Layers className="h-4 w-4 text-rose-400" />
              Try Merge PDF
            </Link>
          </div>
        </div>
      </section>

      {/* Search + Category Tabs */}
      <section className="space-y-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap gap-1.5">
            {[
              { id: 'all', label: 'All Tools' },
              { id: 'live', label: `Ready Now (${liveCount})` },
              { id: 'pdf', label: 'PDF Tools' },
              { id: 'image', label: 'Image Tools' },
              { id: 'workflow', label: 'Workflows' },
              { id: 'roadmap', label: 'Phase 2–3 Roadmap' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setCategory(tab.id)}
                className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors ${
                  initialCategory === tab.id
                    ? 'bg-indigo-600 text-white'
                    : 'bg-slate-900 text-slate-300 border border-slate-800 hover:bg-slate-800'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-72">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search tools (e.g. merge, crop)..."
              className="w-full rounded-xl border border-slate-800 bg-slate-900 pl-9 pr-3 py-2 text-sm text-white placeholder:text-slate-500 focus:border-indigo-500 focus:outline-none"
            />
          </div>
        </div>

        {/* Live Tools Grid */}
        {liveTools.length > 0 && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-bold text-white">
                Local-First Tools (Available Now)
              </h2>
              <span className="text-xs text-slate-400">
                Runs in-browser via pdf-lib, pdf.js &amp; Canvas
              </span>
            </div>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {liveTools.map(renderToolCard)}
            </div>
          </div>
        )}

        {/* Roadmap Tools Grid */}
        {roadmapTools.length > 0 && (
          <div className="space-y-4 pt-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-xl font-bold text-slate-200">
                Upcoming Hybrid Stack Suite (Phase 2 &amp; 3)
              </h2>
              <span className="text-xs text-slate-400">
                Requires Dockerized CLI Workers or FastAPI AI Microservice
              </span>
            </div>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {roadmapTools.map(renderToolCard)}
            </div>
          </div>
        )}

        {filteredTools.length === 0 && (
          <div className="rounded-2xl border border-slate-800 bg-slate-900/50 p-10 text-center text-slate-400">
            No tools matched "{query}". Try clearing your search filter.
          </div>
        )}
      </section>

      {/* Hybrid Architecture Summary */}
      <section className="rounded-3xl border border-slate-800 bg-slate-900/40 p-6 sm:p-8">
        <h2 className="text-lg font-bold text-white mb-4">FormatFlow Hybrid Architecture</h2>
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="rounded-2xl border border-slate-800 bg-slate-950/60 p-4">
            <Cpu className="h-5 w-5 text-emerald-400 mb-2" />
            <h3 className="text-sm font-semibold text-white">Phase 1 · Browser Core (Live)</h3>
            <p className="mt-1 text-xs text-slate-400 leading-relaxed">
              React + TypeScript frontend executing PDF &amp; Image pipelines locally with zero
              uploads, ready to bridge into Rust WASM &amp; Tauri Desktop/Mobile.
            </p>
          </div>
          <div className="rounded-2xl border border-slate-800 bg-slate-950/60 p-4">
            <Server className="h-5 w-5 text-sky-400 mb-2" />
            <h3 className="text-sm font-semibold text-white">Phase 2 · Docker CLI Workers</h3>
            <p className="mt-1 text-xs text-slate-400 leading-relaxed">
              Headless LibreOffice, Ghostscript/QPDF, Headless Chromium, and libvips containers for
              Office conversions, PDF/A, repair, and RAW/HEIC/PSD.
            </p>
          </div>
          <div className="rounded-2xl border border-slate-800 bg-slate-950/60 p-4">
            <Sparkles className="h-5 w-5 text-violet-400 mb-2" />
            <h3 className="text-sm font-semibold text-white">Phase 3 · FastAPI AI Service</h3>
            <p className="mt-1 text-xs text-slate-400 leading-relaxed">
              Python GPU workers for Tesseract/PaddleOCR, rembg background removal, Real-ESRGAN
              upscaling, LLM summarization, and layout-preserving translation.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
};
