import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Search } from 'lucide-react';

interface NavbarProps {
  onOpenCommandPalette: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({ onOpenCommandPalette }) => {
  const location = useLocation();

  const linkClass = (active: boolean) =>
    `px-2.5 py-1.5 rounded-md text-[13px] font-medium transition-colors ${
      active ? 'text-white bg-zinc-800/90' : 'text-zinc-400 hover:text-zinc-100 hover:bg-zinc-900'
    }`;

  return (
    <header className="sticky top-0 z-40 h-14 border-b border-zinc-800/80 bg-[#09090b]/90 backdrop-blur-md">
      <div className="mx-auto flex h-full max-w-[1360px] items-center justify-between px-4 sm:px-6">
        <div className="flex items-center gap-6">
          <Link to="/" className="flex items-center gap-2.5 group">
            <svg
              width="24"
              height="24"
              viewBox="0 0 24 24"
              fill="none"
              aria-hidden="true"
              className="text-zinc-100"
            >
              <rect
                x="2.5"
                y="2.5"
                width="19"
                height="19"
                rx="4.5"
                stroke="currentColor"
                strokeOpacity="0.24"
              />
              <path
                d="M7.5 8.5H16.5M7.5 12H13.5M7.5 15.5H11"
                stroke="currentColor"
                strokeWidth="1.75"
                strokeLinecap="round"
              />
              <circle cx="16.5" cy="15.5" r="2" fill="#3b82f6" />
            </svg>
            <span className="text-[15px] font-semibold tracking-tight text-zinc-100">
              FormatFlow
            </span>
          </Link>

          <nav className="hidden sm:flex items-center gap-1">
            <Link to="/" className={linkClass(location.pathname === '/' && !location.search)}>
              Directory
            </Link>
            <Link
              to="/?category=pdf"
              className={linkClass(location.search.includes('category=pdf'))}
            >
              PDF
            </Link>
            <Link
              to="/?category=image"
              className={linkClass(location.search.includes('category=image'))}
            >
              Images
            </Link>
            <Link to="/workflows" className={linkClass(location.pathname === '/workflows')}>
              Pipelines
            </Link>
            <Link to="/enterprise" className={linkClass(location.pathname === '/enterprise')}>
              Enterprise
            </Link>
            <Link
              to="/developer-api"
              className={linkClass(location.pathname === '/developer-api')}
            >
              API
            </Link>
          </nav>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onOpenCommandPalette}
            className="inline-flex items-center gap-2.5 rounded-lg border border-zinc-800 bg-[#111114] px-3 py-1.5 text-xs text-zinc-400 hover:border-zinc-700 hover:text-zinc-200 transition-colors"
          >
            <Search className="h-3.5 w-3.5 text-zinc-500" />
            <span className="hidden md:inline">Jump to tool...</span>
            <kbd className="rounded border border-zinc-800 bg-zinc-950 px-1.5 py-0.5 font-mono text-[10px] text-zinc-500">
              Ctrl K
            </kbd>
          </button>

          <div
            title="Browser sandbox active"
            className="hidden lg:flex items-center gap-2 rounded-lg border border-zinc-800/80 bg-[#111114] px-2.5 py-1.5 text-[11px] font-mono text-zinc-400"
          >
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
            <span>LOCAL READY</span>
          </div>
        </div>
      </div>
    </header>
  );
};
