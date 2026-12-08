import React, { useEffect, useState } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { CommandPalette } from './components/CommandPalette';
import { IntroSplash } from './components/IntroSplash';
import { Navbar } from './components/Navbar';
import { HomePage } from './pages/HomePage';
import { ToolPage } from './pages/ToolPage';
import { WorkflowPage } from './pages/WorkflowPage';
import { DeveloperApiPage } from './pages/DeveloperApiPage';
import { EnterprisePage } from './pages/EnterprisePage';

export const App: React.FC = () => {
  const [paletteOpen, setPaletteOpen] = useState(false);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  return (
    <BrowserRouter>
      <div className="min-h-screen flex flex-col bg-[#09090b] text-zinc-100">
        <IntroSplash />
        <Navbar onOpenCommandPalette={() => setPaletteOpen(true)} />
        <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} />
        <main className="flex-1">
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/workflows" element={<WorkflowPage />} />
            <Route path="/developer-api" element={<DeveloperApiPage />} />
            <Route path="/enterprise" element={<EnterprisePage />} />
            <Route path="/:slug" element={<ToolPage />} />
          </Routes>
        </main>
        <footer className="border-t border-zinc-900 py-5 px-4 sm:px-6">
          <div className="mx-auto flex max-w-[1360px] flex-wrap items-center justify-between gap-2 text-xs text-zinc-500">
            <span>FormatFlow Workbench</span>
            <span className="font-mono text-[11px] text-zinc-600">
              Browser Sandbox · Worker :8000 · AI :8001
            </span>
          </div>
        </footer>
      </div>
    </BrowserRouter>
  );
};

export default App;
