import React, { useState } from 'react';
import { Cloud, CheckCircle2, Loader2, Settings, X } from 'lucide-react';
import {
  CloudConfig,
  getCloudConfig,
  pickFilesFromDropbox,
  pickFilesFromGoogleDrive,
  saveArtifactToDropbox,
  saveCloudConfig,
  uploadArtifactToGoogleDrive,
} from '../services/cloudStorage';
import { ProcessedArtifact } from '../types/tools';

interface CloudSettingsModalProps {
  open: boolean;
  onClose: () => void;
  config: CloudConfig;
  onSave: (cfg: CloudConfig) => void;
}

const CloudSettingsModal: React.FC<CloudSettingsModalProps> = ({
  open,
  onClose,
  config,
  onSave,
}) => {
  const [draft, setDraft] = useState<CloudConfig>(config);
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-xl border border-zinc-800 bg-[#111114] p-5 space-y-4 shadow-2xl">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-white">Cloud Storage Credentials</h3>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1 text-zinc-400 hover:bg-zinc-800 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="text-xs text-zinc-400 leading-relaxed">
          Enter your OAuth client credentials (or set{' '}
          <code className="font-mono text-zinc-200">VITE_GOOGLE_CLIENT_ID</code>,{' '}
          <code className="font-mono text-zinc-200">VITE_GOOGLE_API_KEY</code>, and{' '}
          <code className="font-mono text-zinc-200">VITE_DROPBOX_APP_KEY</code> in{' '}
          <code className="font-mono text-zinc-200">.env</code>).
        </p>

        <div className="space-y-3">
          <div>
            <label className="block text-xs font-medium text-zinc-300 mb-1">
              Google OAuth Client ID
            </label>
            <input
              type="text"
              value={draft.googleClientId}
              onChange={(e) => setDraft({ ...draft, googleClientId: e.target.value.trim() })}
              placeholder="123456-abc.apps.googleusercontent.com"
              className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 font-mono text-xs text-white"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-zinc-300 mb-1">
              Google Picker API Key
            </label>
            <input
              type="text"
              value={draft.googleApiKey}
              onChange={(e) => setDraft({ ...draft, googleApiKey: e.target.value.trim() })}
              placeholder="AIzaSy..."
              className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 font-mono text-xs text-white"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-zinc-300 mb-1">
              Dropbox App Key
            </label>
            <input
              type="text"
              value={draft.dropboxAppKey}
              onChange={(e) => setDraft({ ...draft, dropboxAppKey: e.target.value.trim() })}
              placeholder="ab12cd34ef56"
              className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 font-mono text-xs text-white"
            />
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-zinc-800 bg-zinc-950 px-3.5 py-2 text-xs font-medium text-zinc-300"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => {
              saveCloudConfig(draft);
              onSave(draft);
              onClose();
            }}
            className="rounded-lg bg-zinc-100 px-3.5 py-2 text-xs font-semibold text-zinc-950 hover:bg-white"
          >
            Save Credentials
          </button>
        </div>
      </div>
    </div>
  );
};

interface CloudImportBarProps {
  multiple: boolean;
  extensions?: string[];
  onFilesImported: (files: File[]) => void;
}

export const CloudImportBar: React.FC<CloudImportBarProps> = ({
  multiple,
  extensions = [],
  onFilesImported,
}) => {
  const [config, setConfig] = useState<CloudConfig>(() => getCloudConfig());
  const [modalOpen, setModalOpen] = useState(false);
  const [busy, setBusy] = useState<'gdrive' | 'dropbox' | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const handleGoogleImport = async () => {
    if (!config.googleClientId || !config.googleApiKey) {
      setModalOpen(true);
      return;
    }
    setBusy('gdrive');
    setStatusMsg(null);
    try {
      const files = await pickFilesFromGoogleDrive(config, multiple);
      if (files.length > 0) onFilesImported(files);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Google Drive import failed.');
    } finally {
      setBusy(null);
    }
  };

  const handleDropboxImport = async () => {
    if (!config.dropboxAppKey) {
      setModalOpen(true);
      return;
    }
    setBusy('dropbox');
    setStatusMsg(null);
    try {
      const files = await pickFilesFromDropbox(config, multiple, extensions);
      if (files.length > 0) onFilesImported(files);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Dropbox import failed.');
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-zinc-800/80 bg-[#111114] px-3 py-2">
        <div className="flex items-center gap-2 text-xs text-zinc-500">
          <Cloud className="h-3.5 w-3.5 text-zinc-400" />
          <span>Import from cloud</span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            disabled={busy !== null}
            onClick={handleGoogleImport}
            className="inline-flex items-center gap-1.5 rounded-md border border-zinc-800 bg-zinc-950 px-2.5 py-1 text-xs font-medium text-zinc-300 hover:border-zinc-700 hover:text-white disabled:opacity-50"
          >
            {busy === 'gdrive' && <Loader2 className="h-3 w-3 animate-spin" />}
            Google Drive
          </button>
          <button
            type="button"
            disabled={busy !== null}
            onClick={handleDropboxImport}
            className="inline-flex items-center gap-1.5 rounded-md border border-zinc-800 bg-zinc-950 px-2.5 py-1 text-xs font-medium text-zinc-300 hover:border-zinc-700 hover:text-white disabled:opacity-50"
          >
            {busy === 'dropbox' && <Loader2 className="h-3 w-3 animate-spin" />}
            Dropbox
          </button>
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            title="Configure Google Drive & Dropbox keys"
            className="rounded-md border border-zinc-800 bg-zinc-950 p-1 text-zinc-500 hover:text-zinc-200"
          >
            <Settings className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {statusMsg && <p className="text-xs text-amber-300 px-1">{statusMsg}</p>}

      <CloudSettingsModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        config={config}
        onSave={setConfig}
      />
    </div>
  );
};

interface CloudExportButtonsProps {
  artifact: ProcessedArtifact;
}

export const CloudExportButtons: React.FC<CloudExportButtonsProps> = ({ artifact }) => {
  const [config, setConfig] = useState<CloudConfig>(() => getCloudConfig());
  const [modalOpen, setModalOpen] = useState(false);
  const [busy, setBusy] = useState<'gdrive' | 'dropbox' | null>(null);
  const [note, setNote] = useState<string | null>(null);

  const handleDriveExport = async () => {
    if (!config.googleClientId) {
      setModalOpen(true);
      return;
    }
    setBusy('gdrive');
    setNote(null);
    try {
      const saved = await uploadArtifactToGoogleDrive(
        config,
        artifact.filename,
        artifact.mimeType,
        artifact.data
      );
      setNote(`Saved "${saved.name}" to Google Drive`);
    } catch (err) {
      setNote(err instanceof Error ? err.message : 'Google Drive upload failed.');
    } finally {
      setBusy(null);
    }
  };

  const handleDropboxExport = async () => {
    if (!config.dropboxAppKey) {
      setModalOpen(true);
      return;
    }
    setBusy('dropbox');
    setNote(null);
    try {
      await saveArtifactToDropbox(config, artifact.filename, artifact.mimeType, artifact.data);
      setNote('Saved to Dropbox');
    } catch (err) {
      setNote(err instanceof Error ? err.message : 'Dropbox export failed.');
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="flex flex-col items-end gap-1">
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          disabled={busy !== null}
          onClick={handleDriveExport}
          title="Save to Google Drive"
          className="inline-flex items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 text-xs font-medium text-zinc-300 hover:border-zinc-700 hover:text-white"
        >
          {busy === 'gdrive' && <Loader2 className="h-3 w-3 animate-spin" />}
          Drive
        </button>
        <button
          type="button"
          disabled={busy !== null}
          onClick={handleDropboxExport}
          title="Save to Dropbox"
          className="inline-flex items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 text-xs font-medium text-zinc-300 hover:border-zinc-700 hover:text-white"
        >
          {busy === 'dropbox' && <Loader2 className="h-3 w-3 animate-spin" />}
          Dropbox
        </button>
      </div>
      {note && (
        <span className="inline-flex items-center gap-1 text-[11px] text-sky-300">
          <CheckCircle2 className="h-3 w-3" />
          {note}
        </span>
      )}
      <CloudSettingsModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        config={config}
        onSave={setConfig}
      />
    </div>
  );
};
