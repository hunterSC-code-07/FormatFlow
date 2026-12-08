import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Layers, ShieldCheck, Workflow, FileText, Image as ImageIcon } from 'lucide-react';

export const Navbar: React.FC = () => {
  const location = useLocation();

  const navLinkClass = (active: boolean) =>
    `px-3 py-1.5 rounded-lg text-sm font-medium transition-colors flex items-center gap-1.5 ${
      active
        ? 'bg-indigo-500/20 text-indigo-300 border border-indigo-500/30'
        : 'text-slate-300 hover:text-white hover:bg-slate-800/70'
    }`;

  return (
    <header className="sticky top-0 z-40 border-b border-slate-800/80 bg-slate-950/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3 sm:px-6">
        <Link to="/" className="flex items-center gap-2.5 group">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 via-violet-500 to-rose-500 shadow-lg shadow-indigo-500/20">
            <Layers className="h-5 w-5 text-white" />
          </div>
          <div>
            <span className="text-lg font-bold tracking-tight text-white group-hover:text-indigo-200 transition-colors">
              FormatFlow
            </span>
            <span className="ml-2 hidden rounded-full bg-emerald-500/15 px-2 py-0.5 text-[11px] font-medium text-emerald-300 border border-emerald-500/25 sm:inline-block">
              Local-First MVP
            </span>
          </div>
        </Link>

        <nav className="flex items-center gap-1 sm:gap-2">
          <Link to="/?category=pdf" className={navLinkClass(location.search.includes('pdf'))}>
            <FileText className="h-4 w-4 text-rose-400" />
            <span className="hidden sm:inline">PDF Tools</span>
          </Link>
          <Link to="/?category=image" className={navLinkClass(location.search.includes('image'))}>
            <ImageIcon className="h-4 w-4 text-indigo-400" />
            <span className="hidden sm:inline">Image Tools</span>
          </Link>
          <Link to="/workflows" className={navLinkClass(location.pathname === '/workflows')}>
            <Workflow className="h-4 w-4 text-violet-400" />
            <span>Workflows</span>
          </Link>
        </nav>

        <div className="hidden md:flex items-center gap-1.5 rounded-full border border-slate-800 bg-slate-900/80 px-3 py-1 text-xs text-slate-400">
          <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
          <span>100% Browser-Local · Zero Upload</span>
        </div>
      </div>
    </header>
  );
};
