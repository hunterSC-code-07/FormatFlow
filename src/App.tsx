import React from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { Navbar } from './components/Navbar';
import { HomePage } from './pages/HomePage';
import { ToolPage } from './pages/ToolPage';
import { WorkflowPage } from './pages/WorkflowPage';

export const App: React.FC = () => {
  return (
    <BrowserRouter>
      <div className="min-h-screen flex flex-col bg-slate-950 text-slate-100">
        <Navbar />
        <main className="flex-1">
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/workflows" element={<WorkflowPage />} />
            <Route path="/:slug" element={<ToolPage />} />
          </Routes>
        </main>
        <footer className="border-t border-slate-900 py-6 text-center text-xs text-slate-500">
          FormatFlow · Phase 1 Local-First MVP (PDF, Image &amp; Custom Workflows)
        </footer>
      </div>
    </BrowserRouter>
  );
};

export default App;
