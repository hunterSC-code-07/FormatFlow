import React, { useState } from 'react';
import { FileCheck2, Loader2, Plus, Trash2 } from 'lucide-react';
import {
  DetectedFormField,
  fillAndBuildPdfForm,
  inspectPdfFormFields,
  NewFormFieldSpec,
} from '../../engines/pdfAdvancedEngine';
import { useFileQueue } from '../../hooks/useFileQueue';
import { ProcessedArtifact, ToolDefinition } from '../../types/tools';
import { generateId, readFileAsUint8Array } from '../../utils/fileHelpers';
import { DropZone } from '../DropZone';
import { ResultsPanel } from '../ResultsPanel';

interface PdfFormsWorkspaceProps {
  tool: ToolDefinition;
}

export const PdfFormsWorkspace: React.FC<PdfFormsWorkspaceProps> = ({ tool }) => {
  const { items, addFiles, clearAll } = useFileQueue(false);
  const active = items[0];

  const [detected, setDetected] = useState<DetectedFormField[]>([]);
  const [values, setValues] = useState<Record<string, string | boolean>>({});
  const [newFields, setNewFields] = useState<NewFormFieldSpec[]>([]);
  const [flatten, setFlatten] = useState(false);
  const [loading, setLoading] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [results, setResults] = useState<ProcessedArtifact[]>([]);

  const handleFilesSelected = async (files: File[]) => {
    setError(null);
    setResults([]);
    setNewFields([]);
    await addFiles(files);
    const f = files[0];
    if (!f) return;
    setLoading(true);
    try {
      const data = await readFileAsUint8Array(f);
      const fields = await inspectPdfFormFields(data);
      setDetected(fields);
      const initVals: Record<string, string | boolean> = {};
      for (const fld of fields) {
        initVals[fld.name] = fld.value;
      }
      setValues(initVals);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not inspect PDF form fields.');
    } finally {
      setLoading(false);
    }
  };

  const addNewField = (kind: NewFormFieldSpec['kind']) => {
    const idx = newFields.length + 1;
    const spec: NewFormFieldSpec = {
      id: generateId('fld'),
      name: `${kind}_field_${idx}`,
      kind,
      pageIndex: 0,
      x: 72,
      y: Math.max(80, 680 - idx * 45),
      width: kind === 'checkbox' ? 18 : 220,
      height: kind === 'checkbox' ? 18 : 24,
      options: kind === 'dropdown' ? ['Yes', 'No', 'Pending'] : undefined,
    };
    setNewFields((prev) => [...prev, spec]);
    setValues((prev) => ({
      ...prev,
      [spec.name]: kind === 'checkbox' ? false : '',
    }));
  };

  const handleSave = async () => {
    if (!active) return;
    setProcessing(true);
    setError(null);
    setResults([]);
    try {
      const data = await readFileAsUint8Array(active.file);
      const out = await fillAndBuildPdfForm(data, values, newFields, flatten, active.name);
      setResults([out]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save PDF form.');
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div className="space-y-6">
      <DropZone
        accept=".pdf"
        multiple={false}
        label="Drop a PDF to detect/fill forms or add fillable fields"
        sublabel={tool.shortDescription}
        onFilesSelected={handleFilesSelected}
      />

      {loading && (
        <div className="flex items-center gap-2 rounded-xl border border-zinc-800 bg-[#111114] p-6 text-sm text-zinc-300">
          <Loader2 className="h-4 w-4 animate-spin text-indigo-400" />
          Scanning PDF AcroForm fields...
        </div>
      )}

      {active && !loading && (
        <div className="rounded-xl border border-zinc-800 bg-[#111114] p-5 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-white">
                {active.name} · {detected.length} existing field(s) detected
              </h3>
              <p className="text-xs text-zinc-400">
                Fill detected fields or append new interactive fields below.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                clearAll();
                setDetected([]);
                setNewFields([]);
                setResults([]);
              }}
              className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-1.5 text-xs text-rose-300"
            >
              Reset
            </button>
          </div>

          {detected.length > 0 && (
            <div className="space-y-3">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                Detected AcroForm Fields
              </h4>
              <div className="grid gap-3 sm:grid-cols-2">
                {detected.map((fld) => (
                  <div
                    key={fld.name}
                    className="rounded-xl border border-zinc-800 bg-zinc-950/80 p-3 space-y-1.5"
                  >
                    <label className="block text-xs font-medium text-zinc-300">{fld.name}</label>
                    {fld.kind === 'checkbox' ? (
                      <label className="flex items-center gap-2 text-sm text-zinc-200 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={Boolean(values[fld.name])}
                          onChange={(e) =>
                            setValues((prev) => ({ ...prev, [fld.name]: e.target.checked }))
                          }
                        />
                        Checked
                      </label>
                    ) : fld.kind === 'dropdown' || fld.kind === 'radio' ? (
                      <select
                        value={String(values[fld.name] ?? '')}
                        onChange={(e) =>
                          setValues((prev) => ({ ...prev, [fld.name]: e.target.value }))
                        }
                        className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 text-sm text-white"
                      >
                        <option value="">Select...</option>
                        {(fld.options ?? []).map((opt) => (
                          <option key={opt} value={opt}>
                            {opt}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <input
                        type="text"
                        value={String(values[fld.name] ?? '')}
                        onChange={(e) =>
                          setValues((prev) => ({ ...prev, [fld.name]: e.target.value }))
                        }
                        className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 text-sm text-white"
                      />
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Add new interactive fields */}
          <div className="space-y-3 border-t border-zinc-800 pt-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                Add New Fillable Fields ({newFields.length})
              </h4>
              <div className="flex flex-wrap gap-1.5">
                {(['text', 'checkbox', 'dropdown'] as const).map((k) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => addNewField(k)}
                    className="inline-flex items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1 text-xs font-medium text-zinc-200 hover:bg-slate-700"
                  >
                    <Plus className="h-3.5 w-3.5 text-indigo-400" />
                    Add {k}
                  </button>
                ))}
              </div>
            </div>

            {newFields.map((nf) => (
              <div
                key={nf.id}
                className="grid gap-2 sm:grid-cols-6 items-center rounded-xl border border-zinc-800 bg-zinc-950/80 p-2.5 text-xs"
              >
                <input
                  type="text"
                  value={nf.name}
                  onChange={(e) => {
                    const nextName = e.target.value;
                    const oldName = nf.name;
                    setNewFields((prev) =>
                      prev.map((x) => (x.id === nf.id ? { ...x, name: nextName } : x))
                    );
                    setValues((prev) => {
                      const copy = { ...prev };
                      const existing = copy[oldName];
                      delete copy[oldName];
                      copy[nextName] = existing ?? (nf.kind === 'checkbox' ? false : '');
                      return copy;
                    });
                  }}
                  className="sm:col-span-2 rounded-lg border border-zinc-800 bg-zinc-950 px-2 py-1 text-white"
                  placeholder="Field name"
                />
                <label className="flex items-center gap-1 text-zinc-400">
                  Pg
                  <input
                    type="number"
                    min={1}
                    max={active.pageCount ?? 99}
                    value={nf.pageIndex + 1}
                    onChange={(e) =>
                      setNewFields((prev) =>
                        prev.map((x) =>
                          x.id === nf.id
                            ? { ...x, pageIndex: Math.max(0, (Number(e.target.value) || 1) - 1) }
                            : x
                        )
                      )
                    }
                    className="w-12 rounded-lg border border-zinc-800 bg-zinc-950 px-1.5 py-1 text-white"
                  />
                </label>
                <label className="flex items-center gap-1 text-zinc-400">
                  X
                  <input
                    type="number"
                    value={nf.x}
                    onChange={(e) =>
                      setNewFields((prev) =>
                        prev.map((x) => (x.id === nf.id ? { ...x, x: Number(e.target.value) || 0 } : x))
                      )
                    }
                    className="w-16 rounded-lg border border-zinc-800 bg-zinc-950 px-1.5 py-1 text-white"
                  />
                </label>
                <label className="flex items-center gap-1 text-zinc-400">
                  Y
                  <input
                    type="number"
                    value={nf.y}
                    onChange={(e) =>
                      setNewFields((prev) =>
                        prev.map((x) => (x.id === nf.id ? { ...x, y: Number(e.target.value) || 0 } : x))
                      )
                    }
                    className="w-16 rounded-lg border border-zinc-800 bg-zinc-950 px-1.5 py-1 text-white"
                  />
                </label>
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => setNewFields((prev) => prev.filter((x) => x.id !== nf.id))}
                    className="rounded p-1 text-zinc-400 hover:text-rose-400"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          <label className="flex items-center gap-2 text-sm text-zinc-300 cursor-pointer">
            <input
              type="checkbox"
              checked={flatten}
              onChange={(e) => setFlatten(e.target.checked)}
            />
            Flatten form fields (make filled values permanent / read-only)
          </label>

          {error && (
            <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
              {error}
            </div>
          )}

          <button
            type="button"
            disabled={processing}
            onClick={handleSave}
            className="inline-flex items-center gap-2 rounded-xl bg-zinc-100 px-5 py-2.5 text-xs font-semibold text-zinc-950 hover:bg-white"
          >
            {processing ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Saving Form PDF...
              </>
            ) : (
              <>
                <FileCheck2 className="h-4 w-4" />
                Save PDF Form
              </>
            )}
          </button>
        </div>
      )}

      <ResultsPanel artifacts={results} onReset={() => setResults([])} />
    </div>
  );
};
