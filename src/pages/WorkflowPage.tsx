import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowRight,
  ArrowUp,
  BookmarkPlus,
  Loader2,
  Play,
  Plus,
  Trash2,
  Workflow,
} from 'lucide-react';
import {
  createDefaultStep,
  DEFAULT_WORKFLOW_PRESETS,
  getPipelineOutputType,
  getStepMeta,
  runWorkflowPipeline,
  validateWorkflowPipeline,
  WORKFLOW_STEP_CATALOG,
  WorkflowMediaType,
  WorkflowPreset,
  WorkflowStep,
} from '../engines/workflowEngine';
import { WatermarkGridPosition } from '../engines/imageEngine';
import { useFileQueue } from '../hooks/useFileQueue';
import { ProcessedArtifact } from '../types/tools';
import { generateId, readFileAsUint8Array } from '../utils/fileHelpers';
import { DropZone } from '../components/DropZone';
import { FileQueueList } from '../components/FileQueueList';
import { ResultsPanel } from '../components/ResultsPanel';

const STORAGE_KEY = 'formatflow_saved_workflows_v1';

export const WorkflowPage: React.FC = () => {
  const [inputType, setInputType] = useState<WorkflowMediaType>('image');
  const [steps, setSteps] = useState<WorkflowStep[]>(DEFAULT_WORKFLOW_PRESETS[0].steps);
  const [workflowName, setWorkflowName] = useState('My Custom Workflow');
  const [savedWorkflows, setSavedWorkflows] = useState<WorkflowPreset[]>([]);

  const { items, addFiles, removeItem, clearAll, sortItems, moveItem } = useFileQueue(true);

  const [running, setRunning] = useState(false);
  const [progressText, setProgressText] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [results, setResults] = useState<ProcessedArtifact[]>([]);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as WorkflowPreset[];
        if (Array.isArray(parsed)) setSavedWorkflows(parsed);
      }
    } catch {
      // Ignore invalid localStorage state
    }
  }, []);

  const currentTailType = getPipelineOutputType(inputType, steps);
  const validation = validateWorkflowPipeline(inputType, steps);
  const compatibleStepsToAdd = WORKFLOW_STEP_CATALOG.filter(
    (s) => s.inputType === currentTailType
  );

  const loadPreset = (preset: WorkflowPreset) => {
    setInputType(preset.inputType);
    setSteps(
      preset.steps.map(
        (s) => ({ ...s, id: generateId('step'), config: { ...s.config } }) as WorkflowStep
      )
    );
    setWorkflowName(preset.name);
    clearAll();
    setResults([]);
    setError(null);
  };

  const addStep = (kind: WorkflowStep['kind']) => {
    setSteps((prev) => [...prev, createDefaultStep(kind)]);
    setResults([]);
  };

  const removeStep = (id: string) => {
    setSteps((prev) => prev.filter((s) => s.id !== id));
    setResults([]);
  };

  const moveStep = (idx: number, delta: number) => {
    const target = idx + delta;
    if (target < 0 || target >= steps.length) return;
    setSteps((prev) => {
      const copy = [...prev];
      const [item] = copy.splice(idx, 1);
      copy.splice(target, 0, item);
      return copy;
    });
  };

  const updateStepConfig = (id: string, patch: Record<string, unknown>) => {
    setSteps((prev) =>
      prev.map((s) =>
        s.id === id ? ({ ...s, config: { ...s.config, ...patch } } as WorkflowStep) : s
      )
    );
  };

  const saveWorkflow = () => {
    const entry: WorkflowPreset = {
      id: generateId('wf'),
      name: workflowName.trim() || 'Saved Workflow',
      description: `${steps.length} step${steps.length === 1 ? '' : 's'} · starts with ${inputType.toUpperCase()}`,
      inputType,
      steps,
    };
    const next = [entry, ...savedWorkflows].slice(0, 10);
    setSavedWorkflows(next);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore storage quota errors
    }
  };

  const deleteSavedWorkflow = (id: string) => {
    const next = savedWorkflows.filter((w) => w.id !== id);
    setSavedWorkflows(next);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  const handleRunWorkflow = async () => {
    if (!validation.valid) {
      setError(validation.error ?? 'Workflow pipeline has incompatible steps.');
      return;
    }
    if (items.length === 0) {
      setError(`Upload at least one ${inputType.toUpperCase()} file to run this workflow.`);
      return;
    }

    setRunning(true);
    setError(null);
    setResults([]);
    setProgressText('Initializing pipeline...');

    try {
      const initialItems = await Promise.all(
        items.map(async (item) => ({
          id: item.id,
          filename: item.name,
          mimeType:
            item.type || (inputType === 'pdf' ? 'application/pdf' : 'image/jpeg'),
          data: await readFileAsUint8Array(item.file),
          originalSize: item.size,
        }))
      );

      const produced = await runWorkflowPipeline(
        inputType,
        steps,
        initialItems,
        (stepIdx, label, count) => {
          setProgressText(
            `Running step ${stepIdx + 1}/${steps.length}: ${label} (${count} item${
              count === 1 ? '' : 's'
            })...`
          );
        }
      );
      setResults(produced);
      setProgressText(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Workflow execution failed.');
      setProgressText(null);
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-7 sm:px-6 space-y-7">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-zinc-800/80 pb-5">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-widest text-zinc-500 mb-1">
            Automation Pipelines
          </p>
          <h1 className="text-2xl font-semibold tracking-tight text-white">Pipeline Builder</h1>
          <p className="mt-1 text-sm text-zinc-400">
            Chain PDF and image operations into reusable local sequences.
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-md border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-1 font-mono text-[11px] text-emerald-400">
          <Workflow className="h-3.5 w-3.5" />
          LOCAL PIPELINE
        </span>
      </div>

      {/* Presets & Saved Workflows */}
      <div className="space-y-3">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
          Quick Templates &amp; Saved Workflows
        </h2>
        <div className="grid gap-3 sm:grid-cols-3">
          {DEFAULT_WORKFLOW_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => loadPreset(preset)}
              className="text-left rounded-xl border border-zinc-800 bg-[#111114] p-4 hover:border-zinc-600 hover:bg-[#16161a] transition-colors"
            >
              <div className="flex items-center justify-between gap-2 mb-1">
                <span className="text-xs font-semibold uppercase text-indigo-300">
                  {preset.inputType.toUpperCase()} Pipeline
                </span>
                <span className="text-[11px] text-zinc-500">{preset.steps.length} steps</span>
              </div>
              <p className="text-sm font-semibold text-white">{preset.name}</p>
              <p className="mt-1 text-xs text-zinc-400">{preset.description}</p>
            </button>
          ))}
        </div>

        {savedWorkflows.length > 0 && (
          <div className="flex flex-wrap gap-2 pt-1">
            {savedWorkflows.map((wf) => (
              <div
                key={wf.id}
                className="inline-flex items-center gap-2 rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-1.5 text-xs"
              >
                <button
                  type="button"
                  onClick={() => loadPreset(wf)}
                  className="font-medium text-indigo-300 hover:text-white"
                >
                  {wf.name}
                </button>
                <button
                  type="button"
                  onClick={() => deleteSavedWorkflow(wf.id)}
                  title="Delete saved workflow"
                  className="text-zinc-500 hover:text-rose-400"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left: Pipeline Builder */}
        <div className="lg:col-span-7 space-y-4">
          <div className="rounded-xl border border-zinc-800 bg-[#111114] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold uppercase text-zinc-400">Input Type:</span>
                {(['image', 'pdf'] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => {
                      if (t !== inputType) {
                        setInputType(t);
                        setSteps([]);
                        clearAll();
                        setResults([]);
                      }
                    }}
                    className={`rounded-lg px-3 py-1 text-xs font-semibold uppercase border ${
                      inputType === t
                        ? 'border-blue-500 bg-blue-500/15 text-blue-200'
                        : 'border-zinc-800 bg-zinc-950 text-zinc-400'
                    }`}
                  >
                    {t}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={workflowName}
                  onChange={(e) => setWorkflowName(e.target.value)}
                  className="w-40 rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1 text-xs text-white"
                  placeholder="Workflow name"
                />
                <button
                  type="button"
                  disabled={steps.length === 0}
                  onClick={saveWorkflow}
                  className="inline-flex items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1 text-xs font-medium text-zinc-200 hover:bg-slate-700 disabled:opacity-40"
                >
                  <BookmarkPlus className="h-3.5 w-3.5" />
                  Save
                </button>
              </div>
            </div>

            {/* Steps List */}
            {steps.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-700 p-6 text-center text-sm text-zinc-400">
                No steps yet. Add a {inputType.toUpperCase()} step below to start building your
                workflow.
              </div>
            ) : (
              <div className="space-y-3">
                {steps.map((step, idx) => {
                  const meta = getStepMeta(step.kind);
                  return (
                    <div
                      key={step.id}
                      className="rounded-xl border border-zinc-800 bg-zinc-950/90 p-3.5 space-y-3"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-indigo-500/20 text-xs font-bold text-indigo-300">
                            {idx + 1}
                          </span>
                          <span className="text-sm font-semibold text-white">{meta.label}</span>
                          <span className="inline-flex items-center gap-1 rounded-md bg-[#111114] px-2 py-0.5 text-[10px] font-medium text-zinc-400 border border-zinc-800">
                            {meta.inputType.toUpperCase()}
                            <ArrowRight className="h-2.5 w-2.5" />
                            {meta.outputType.toUpperCase()}
                          </span>
                        </div>

                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => moveStep(idx, -1)}
                            className="rounded p-1 text-zinc-400 hover:bg-zinc-900 disabled:opacity-30"
                          >
                            <ArrowUp className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === steps.length - 1}
                            onClick={() => moveStep(idx, 1)}
                            className="rounded p-1 text-zinc-400 hover:bg-zinc-900 disabled:opacity-30"
                          >
                            <ArrowDown className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => removeStep(step.id)}
                            className="rounded p-1 text-zinc-400 hover:bg-rose-500/20 hover:text-rose-300"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>

                      {/* Inline step parameters */}
                      <div className="flex flex-wrap gap-3 text-xs">
                        {step.kind === 'resize-image' && (
                          <label className="flex items-center gap-2 text-zinc-300">
                            Scale %:
                            <input
                              type="number"
                              min={10}
                              max={200}
                              value={step.config.percentage}
                              onChange={(e) =>
                                updateStepConfig(step.id, {
                                  percentage: Number(e.target.value) || 50,
                                })
                              }
                              className="w-20 rounded-lg border border-zinc-800 bg-zinc-950 px-2 py-1 text-white"
                            />
                          </label>
                        )}
                        {step.kind === 'compress-image' && (
                          <label className="flex items-center gap-2 text-zinc-300">
                            Quality ({Math.round(step.config.quality * 100)}%):
                            <input
                              type="range"
                              min={0.2}
                              max={1}
                              step={0.05}
                              value={step.config.quality}
                              onChange={(e) =>
                                updateStepConfig(step.id, { quality: Number(e.target.value) })
                              }
                              className="accent-blue-500"
                            />
                          </label>
                        )}
                        {step.kind === 'watermark-image' && (
                          <>
                            <input
                              type="text"
                              value={step.config.text}
                              onChange={(e) => updateStepConfig(step.id, { text: e.target.value })}
                              placeholder="Watermark text"
                              className="rounded-lg border border-zinc-800 bg-zinc-950 px-2 py-1 text-white"
                            />
                            <select
                              value={step.config.position}
                              onChange={(e) =>
                                updateStepConfig(step.id, {
                                  position: e.target.value as WatermarkGridPosition,
                                })
                              }
                              className="rounded-lg border border-zinc-800 bg-zinc-950 px-2 py-1 text-white"
                            >
                              <option value="bottom-right">Bottom Right</option>
                              <option value="bottom-left">Bottom Left</option>
                              <option value="center">Center</option>
                              <option value="top-right">Top Right</option>
                            </select>
                          </>
                        )}
                        {step.kind === 'convert-image' && (
                          <select
                            value={step.config.targetFormat}
                            onChange={(e) =>
                              updateStepConfig(step.id, { targetFormat: e.target.value })
                            }
                            className="rounded-lg border border-zinc-800 bg-zinc-950 px-2 py-1 text-white"
                          >
                            <option value="image/jpeg">JPG</option>
                            <option value="image/png">PNG</option>
                            <option value="image/webp">WEBP</option>
                          </select>
                        )}
                        {step.kind === 'images-to-pdf' && (
                          <select
                            value={step.config.pageSize}
                            onChange={(e) =>
                              updateStepConfig(step.id, { pageSize: e.target.value })
                            }
                            className="rounded-lg border border-zinc-800 bg-zinc-950 px-2 py-1 text-white"
                          >
                            <option value="a4">A4 Page</option>
                            <option value="letter">US Letter</option>
                            <option value="fit">Fit to Image</option>
                          </select>
                        )}
                        {(step.kind === 'rotate-pdf' || step.kind === 'rotate-image') && (
                          <select
                            value={step.config.degrees}
                            onChange={(e) =>
                              updateStepConfig(step.id, {
                                degrees: Number(e.target.value) as 90 | 180 | 270,
                              })
                            }
                            className="rounded-lg border border-zinc-800 bg-zinc-950 px-2 py-1 text-white"
                          >
                            <option value={90}>90° Clockwise</option>
                            <option value={180}>180°</option>
                            <option value={270}>270° Clockwise</option>
                          </select>
                        )}
                        {step.kind === 'add-page-numbers' && (
                          <select
                            value={step.config.position}
                            onChange={(e) =>
                              updateStepConfig(step.id, { position: e.target.value })
                            }
                            className="rounded-lg border border-zinc-800 bg-zinc-950 px-2 py-1 text-white"
                          >
                            <option value="bottom-center">Bottom Center</option>
                            <option value="bottom-right">Bottom Right</option>
                            <option value="bottom-left">Bottom Left</option>
                            <option value="top-center">Top Center</option>
                          </select>
                        )}
                        {step.kind === 'watermark-pdf' && (
                          <>
                            <input
                              type="text"
                              value={step.config.text}
                              onChange={(e) => updateStepConfig(step.id, { text: e.target.value })}
                              placeholder="PDF watermark text"
                              className="rounded-lg border border-zinc-800 bg-zinc-950 px-2 py-1 text-white"
                            />
                            <select
                              value={step.config.position}
                              onChange={(e) =>
                                updateStepConfig(step.id, { position: e.target.value })
                              }
                              className="rounded-lg border border-zinc-800 bg-zinc-950 px-2 py-1 text-white"
                            >
                              <option value="center">Centered</option>
                              <option value="tiled">Tiled</option>
                            </select>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {!validation.valid && steps.length > 0 && (
              <div className="flex items-start gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-200">
                <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{validation.error}</span>
              </div>
            )}

            {/* Add Step Buttons */}
            <div className="border-t border-zinc-800 pt-4">
              <p className="text-xs font-medium text-zinc-400 mb-2">
                Add Compatible Step (Accepting {currentTailType.toUpperCase()}):
              </p>
              <div className="flex flex-wrap gap-1.5">
                {compatibleStepsToAdd.map((stepMeta) => (
                  <button
                    key={stepMeta.kind}
                    type="button"
                    onClick={() => addStep(stepMeta.kind)}
                    className="inline-flex items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-900/80 px-2.5 py-1.5 text-xs font-medium text-zinc-200 hover:border-indigo-500 hover:bg-zinc-900"
                  >
                    <Plus className="h-3.5 w-3.5 text-indigo-400" />
                    {stepMeta.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Right: Upload & Execute */}
        <div className="lg:col-span-5 space-y-4">
          <DropZone
            accept={inputType === 'pdf' ? '.pdf' : '.jpg,.jpeg,.png,.webp'}
            multiple
            label={`Drop ${inputType.toUpperCase()} files for this workflow`}
            sublabel={`Final output type: ${validation.finalOutputType.toUpperCase()}`}
            onFilesSelected={(files) => {
              setResults([]);
              setError(null);
              addFiles(files);
            }}
          />

          <FileQueueList
            items={items}
            allowReorder
            onSort={sortItems}
            onMove={moveItem}
            onRemove={removeItem}
            onClearAll={() => {
              clearAll();
              setResults([]);
            }}
          />

          {error && (
            <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
              {error}
            </div>
          )}

          {progressText && (
            <div className="rounded-xl border border-indigo-500/30 bg-indigo-500/10 px-4 py-3 text-sm text-indigo-200 flex items-center gap-2">
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>{progressText}</span>
            </div>
          )}

          <button
            type="button"
            disabled={running || !validation.valid || items.length === 0}
            onClick={handleRunWorkflow}
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-zinc-100 px-5 py-3 text-xs font-semibold text-zinc-950 hover:bg-white disabled:opacity-40 disabled:pointer-events-none"
          >
            {running ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Executing Pipeline...
              </>
            ) : (
              <>
                <Play className="h-4 w-4" />
                Run {steps.length}-Step Workflow
              </>
            )}
          </button>

          <ResultsPanel
            artifacts={results}
            zipBaseName="formatflow_workflow_output.zip"
            onReset={() => setResults([])}
          />
        </div>
      </div>
    </div>
  );
};
