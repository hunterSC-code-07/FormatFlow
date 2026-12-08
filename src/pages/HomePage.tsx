import React, { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  ArrowUpRight,
  FileText,
  Image as ImageIcon,
  Search,
  Workflow,
} from 'lucide-react';
import { TOOL_CATALOG } from '../data/toolCatalog';
import { fetchAiHealth } from '../services/aiClient';
import { fetchGatewayHealth } from '../services/gatewayClient';
import { fetchWorkerHealth } from '../services/workerClient';
import { ToolDefinition } from '../types/tools';

interface SectionGroup {
  id: string;
  title: string;
  subtitle: string;
  tools: ToolDefinition[];
}

export const HomePage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const activeFilter = searchParams.get('category') || 'all';
  const [query, setQuery] = useState('');
  const [workerOnline, setWorkerOnline] = useState<boolean | null>(null);
  const [aiOnline, setAiOnline] = useState<boolean | null>(null);
  const [gatewayOnline, setGatewayOnline] = useState<boolean | null>(null);

  useEffect(() => {
    let mounted = true;
    void fetchWorkerHealth().then((res) => {
      if (mounted) setWorkerOnline(res.online);
    });
    void fetchAiHealth().then((res) => {
      if (mounted) setAiOnline(res.online);
    });
    void fetchGatewayHealth().then((res) => {
      if (mounted) setGatewayOnline(res.online);
    });
    return () => {
      mounted = false;
    };
  }, []);

  const filteredTools = useMemo(() => {
    const q = query.trim().toLowerCase();
    return TOOL_CATALOG.filter((tool) => {
      if (activeFilter === 'live' && tool.availability !== 'live') return false;
      if (activeFilter === 'worker' && tool.availability !== 'worker') return false;
      if (activeFilter === 'ai' && tool.availability !== 'ai') return false;
      if (activeFilter === 'pdf' && tool.category !== 'pdf') return false;
      if (activeFilter === 'image' && tool.category !== 'image') return false;
      if (activeFilter === 'workflow' && tool.category !== 'workflow') return false;

      if (!q) return true;
      return (
        tool.name.toLowerCase().includes(q) ||
        tool.shortDescription.toLowerCase().includes(q) ||
        tool.subCategory.toLowerCase().includes(q) ||
        tool.acceptedExtensions.some((e) => e.includes(q))
      );
    });
  }, [activeFilter, query]);

  const sections = useMemo<SectionGroup[]>(() => {
    const groups: SectionGroup[] = [
      {
        id: 'pdf-organize-edit',
        title: 'Organize & Edit PDF',
        subtitle: 'Page manipulation, annotations, margins, and compression',
        tools: filteredTools.filter(
          (t) =>
            t.category === 'pdf' &&
            (t.subCategory === 'Organize PDF' ||
              t.subCategory === 'Edit PDF' ||
              t.subCategory === 'Optimize PDF')
        ),
      },
      {
        id: 'pdf-convert',
        title: 'Convert PDF & Office',
        subtitle: 'Bidirectional PDF, Office documents, HTML, Markdown, and PDF/A',
        tools: filteredTools.filter(
          (t) =>
            t.category === 'pdf' &&
            (t.subCategory === 'Convert to PDF' || t.subCategory === 'Convert from PDF')
        ),
      },
      {
        id: 'pdf-security-ai',
        title: 'Security, Signatures & Document AI',
        subtitle: 'SES/AES signatures, Smart Redact, diff compare, OCR, and LLM tools',
        tools: filteredTools.filter(
          (t) =>
            t.category === 'pdf' &&
            (t.subCategory === 'Security & Signatures' || t.subCategory === 'AI-Powered PDF')
        ),
      },
      {
        id: 'image-studio',
        title: 'Image Studio',
        subtitle: 'Compression, cropping, batch sizing, animated GIFs, and exotic formats',
        tools: filteredTools.filter((t) => t.category === 'image'),
      },
      {
        id: 'pipelines',
        title: 'Automation Pipelines',
        subtitle: 'Chain multi-step PDF and image tasks locally',
        tools: filteredTools.filter((t) => t.category === 'workflow'),
      },
    ];

    return groups.filter((g) => g.tools.length > 0);
  }, [filteredTools]);

  const setCategory = (cat: string) => {
    if (cat === 'all') setSearchParams({});
    else setSearchParams({ category: cat });
  };

  const counts = useMemo(
    () => ({
      all: TOOL_CATALOG.length,
      live: TOOL_CATALOG.filter((t) => t.availability === 'live').length,
      worker: TOOL_CATALOG.filter((t) => t.availability === 'worker').length,
      ai: TOOL_CATALOG.filter((t) => t.availability === 'ai').length,
    }),
    []
  );

  const renderTile = (tool: ToolDefinition) => {
    const runtimeBadge =
      tool.availability === 'live'
        ? { label: 'LOCAL', cls: 'text-emerald-400 border-emerald-500/25 bg-emerald-500/10' }
        : tool.availability === 'worker'
          ? { label: 'CLI', cls: 'text-blue-400 border-blue-500/25 bg-blue-500/10' }
          : { label: 'AI', cls: 'text-amber-300 border-amber-500/25 bg-amber-500/10' };

    return (
      <Link
        key={tool.id}
        to={`/${tool.slug}`}
        className="group flex flex-col justify-between rounded-xl border border-zinc-800/90 bg-[#111114] p-4 transition-colors hover:border-zinc-600 hover:bg-[#16161a]"
      >
        <div>
          <div className="mb-2.5 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-zinc-800 bg-zinc-950 text-zinc-400 group-hover:text-zinc-200 transition-colors">
                {tool.category === 'workflow' ? (
                  <Workflow className="h-3.5 w-3.5" />
                ) : tool.category === 'pdf' ? (
                  <FileText className="h-3.5 w-3.5" />
                ) : (
                  <ImageIcon className="h-3.5 w-3.5" />
                )}
              </span>
              <h3 className="truncate text-[14px] font-semibold text-zinc-100 group-hover:text-white">
                {tool.name}
              </h3>
            </div>
            <span
              className={`shrink-0 rounded border px-1.5 py-0.5 font-mono text-[10px] font-medium ${runtimeBadge.cls}`}
            >
              {runtimeBadge.label}
            </span>
          </div>

          <p className="text-[13px] leading-relaxed text-zinc-400 line-clamp-2">
            {tool.shortDescription}
          </p>
        </div>

        <div className="mt-3 flex items-center justify-between text-[11px] text-zinc-500">
          <span className="font-mono truncate">
            {tool.acceptedExtensions.length > 0
              ? tool.acceptedExtensions.slice(0, 4).join(' ')
              : 'URL / Pipeline'}
          </span>
          <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-zinc-600 group-hover:text-zinc-300 transition-colors" />
        </div>
      </Link>
    );
  };

  return (
    <div className="mx-auto max-w-[1360px] px-4 py-8 sm:px-6 space-y-8">
      {/* Studio Header + Live Telemetry */}
      <section className="grid gap-6 border-b border-zinc-800/80 pb-8 lg:grid-cols-12 lg:items-end">
        <div className="lg:col-span-8 space-y-3">
          <p className="font-mono text-[11px] uppercase tracking-widest text-zinc-500">
            FormatFlow Studio · {counts.all} Tools
          </p>
          <h1 className="text-2xl font-semibold tracking-tight text-white sm:text-3xl">
            Document &amp; image processing without the bloat.
          </h1>
          <p className="max-w-2xl text-sm leading-relaxed text-zinc-400">
            Run PDF, image, signature, redaction, and multi-step pipelines directly inside your
            browser sandbox, or route heavy Office, Chromium, and OCR workloads to your local
            container engines.
          </p>
          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            <Link
              to="/workflows"
              className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-100 px-3.5 py-2 text-xs font-semibold text-zinc-950 hover:bg-white transition-colors"
            >
              <Workflow className="h-3.5 w-3.5" />
              Open Pipeline Builder
            </Link>
            <Link
              to="/merge-pdf"
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-[#111114] px-3.5 py-2 text-xs font-medium text-zinc-300 hover:border-zinc-700 hover:text-white transition-colors"
            >
              Merge PDFs
            </Link>
            <Link
              to="/compress-image"
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-[#111114] px-3.5 py-2 text-xs font-medium text-zinc-300 hover:border-zinc-700 hover:text-white transition-colors"
            >
              Compress Images
            </Link>
          </div>
        </div>

        {/* Live Engine Matrix */}
        <div className="lg:col-span-4 rounded-xl border border-zinc-800/90 bg-[#111114] p-4 space-y-2.5">
          <div className="flex items-center justify-between text-[11px] font-mono uppercase tracking-wider text-zinc-500">
            <span>Execution Runtimes</span>
            <span>{counts.live} Local Ready</span>
          </div>
          <div className="divide-y divide-zinc-800/80 text-xs">
            <div className="flex items-center justify-between py-2">
              <span className="text-zinc-300">Browser Sandbox</span>
              <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-emerald-400">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                ACTIVE ({counts.live})
              </span>
            </div>
            <div className="flex items-center justify-between py-2">
              <span className="text-zinc-300">CLI Worker (:8000)</span>
              <span
                className={`inline-flex items-center gap-1.5 font-mono text-[11px] ${
                  workerOnline ? 'text-blue-400' : 'text-zinc-500'
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    workerOnline ? 'bg-blue-400' : 'bg-zinc-600'
                  }`}
                />
                {workerOnline === null ? 'CHECKING' : workerOnline ? 'ONLINE' : 'STANDBY'}
              </span>
            </div>
            <div className="flex items-center justify-between py-2">
              <span className="text-zinc-300">AI Service (:8001)</span>
              <span
                className={`inline-flex items-center gap-1.5 font-mono text-[11px] ${
                  aiOnline ? 'text-amber-300' : 'text-zinc-500'
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    aiOnline ? 'bg-amber-300' : 'bg-zinc-600'
                  }`}
                />
                {aiOnline === null ? 'CHECKING' : aiOnline ? 'ONLINE' : 'STANDBY'}
              </span>
            </div>
            <div className="flex items-center justify-between pt-2">
              <span className="text-zinc-300">Enterprise Gateway (:8080)</span>
              <span
                className={`inline-flex items-center gap-1.5 font-mono text-[11px] ${
                  gatewayOnline ? 'text-emerald-400' : 'text-zinc-500'
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    gatewayOnline ? 'bg-emerald-400' : 'bg-zinc-600'
                  }`}
                />
                {gatewayOnline === null ? 'CHECKING' : gatewayOnline ? 'ONLINE' : 'STANDBY'}
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Filter & Search Bar */}
      <section className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-1 rounded-lg border border-zinc-800/90 bg-[#111114] p-1">
          {[
            { id: 'all', label: `All (${counts.all})` },
            { id: 'live', label: `Local (${counts.live})` },
            { id: 'worker', label: `CLI (${counts.worker})` },
            { id: 'ai', label: `AI (${counts.ai})` },
            { id: 'pdf', label: 'PDF' },
            { id: 'image', label: 'Images' },
            { id: 'workflow', label: 'Pipelines' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setCategory(tab.id)}
              className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors ${
                activeFilter === tab.id
                  ? 'bg-zinc-800 text-white'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter by tool or extension (.heic)..."
            className="w-full rounded-lg border border-zinc-800 bg-[#111114] pl-8 pr-3 py-2 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-zinc-600 focus:outline-none"
          />
        </div>
      </section>

      {/* Categorized Sections */}
      {sections.length > 0 ? (
        <div className="space-y-10">
          {sections.map((section) => (
            <section key={section.id} className="space-y-3.5">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div>
                  <h2 className="text-base font-semibold text-zinc-100">{section.title}</h2>
                  <p className="text-xs text-zinc-500">{section.subtitle}</p>
                </div>
                <span className="font-mono text-[11px] text-zinc-600 tabular-nums">
                  {section.tools.length} tools
                </span>
              </div>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {section.tools.map(renderTile)}
              </div>
            </section>
          ))}
        </div>
      ) : (
        <div className="rounded-xl border border-zinc-800 bg-[#111114] p-10 text-center text-sm text-zinc-500">
          No tools matched &ldquo;{query}&rdquo;.
        </div>
      )}
    </div>
  );
};
