export interface CloudConfig {
  googleClientId: string;
  googleApiKey: string;
  dropboxAppKey: string;
}

const CLOUD_CONFIG_KEY = 'formatflow_cloud_config_v1';

export function getCloudConfig(): CloudConfig {
  const defaults: CloudConfig = {
    googleClientId: (import.meta.env.VITE_GOOGLE_CLIENT_ID as string) || '',
    googleApiKey: (import.meta.env.VITE_GOOGLE_API_KEY as string) || '',
    dropboxAppKey: (import.meta.env.VITE_DROPBOX_APP_KEY as string) || '',
  };

  try {
    const raw = localStorage.getItem(CLOUD_CONFIG_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<CloudConfig>;
    return {
      googleClientId: parsed.googleClientId ?? defaults.googleClientId,
      googleApiKey: parsed.googleApiKey ?? defaults.googleApiKey,
      dropboxAppKey: parsed.dropboxAppKey ?? defaults.dropboxAppKey,
    };
  } catch {
    return defaults;
  }
}

export function saveCloudConfig(config: CloudConfig): void {
  try {
    localStorage.setItem(CLOUD_CONFIG_KEY, JSON.stringify(config));
  } catch {
    // ignore quota errors
  }
}

function loadScriptOnce(src: string, id: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const existing = document.getElementById(id) as HTMLScriptElement | null;
    if (existing) {
      if (existing.dataset.loaded === 'true') {
        resolve();
      } else {
        existing.addEventListener('load', () => resolve(), { once: true });
        existing.addEventListener('error', () => reject(new Error(`Failed to load ${src}`)), {
          once: true,
        });
      }
      return;
    }

    const script = document.createElement('script');
    script.id = id;
    script.src = src;
    script.async = true;
    script.onload = () => {
      script.dataset.loaded = 'true';
      resolve();
    };
    script.onerror = () => reject(new Error(`Failed to load ${src}`));
    document.head.appendChild(script);
  });
}

interface GoogleGlobals {
  gapi?: {
    load: (api: string, cb: () => void) => void;
  };
  google?: {
    accounts: {
      oauth2: {
        initTokenClient: (cfg: {
          client_id: string;
          scope: string;
          callback: (resp: { access_token?: string; error?: string }) => void;
        }) => { requestAccessToken: () => void };
      };
    };
    picker: {
      PickerBuilder: new () => {
        addView: (view: unknown) => unknown;
        setOAuthToken: (token: string) => unknown;
        setDeveloperKey: (key: string) => unknown;
        setCallback: (cb: (data: { action: string; docs?: Array<{ id: string; name: string; mimeType: string }> }) => void) => unknown;
        enableFeature: (feat: unknown) => unknown;
        build: () => { setVisible: (v: boolean) => void };
      };
      ViewId: { DOCS: unknown };
      Feature: { MULTISELECT_ENABLED: unknown };
      Action: { PICKED: string; CANCEL: string };
    };
  };
  Dropbox?: {
    choose: (opts: {
      success: (files: Array<{ link: string; name: string }>) => void;
      cancel?: () => void;
      linkType: 'direct' | 'preview';
      multiselect: boolean;
      extensions?: string[];
    }) => void;
    save: (opts: {
      files: Array<{ url: string; filename: string }>;
      success?: () => void;
      error?: (msg: string) => void;
    }) => void;
    appKey?: string;
  };
}

function getWin(): Window & GoogleGlobals {
  return window as Window & GoogleGlobals;
}

async function requestGoogleAccessToken(clientId: string, scope: string): Promise<string> {
  await loadScriptOnce('https://accounts.google.com/gsi/client', 'ff-gsi-script');
  const win = getWin();
  if (!win.google?.accounts?.oauth2) {
    throw new Error('Google Identity Services failed to initialize.');
  }
  return new Promise<string>((resolve, reject) => {
    const client = win.google!.accounts.oauth2.initTokenClient({
      client_id: clientId,
      scope,
      callback: (resp) => {
        if (resp.error || !resp.access_token) {
          reject(new Error(resp.error || 'Google authentication cancelled.'));
        } else {
          resolve(resp.access_token);
        }
      },
    });
    client.requestAccessToken();
  });
}

export async function pickFilesFromGoogleDrive(
  config: CloudConfig,
  multiple: boolean
): Promise<File[]> {
  if (!config.googleClientId || !config.googleApiKey) {
    throw new Error('Configure Google Client ID and API Key in Cloud Settings first.');
  }

  const token = await requestGoogleAccessToken(
    config.googleClientId,
    'https://www.googleapis.com/auth/drive.readonly'
  );

  await loadScriptOnce('https://apis.google.com/js/api.js', 'ff-gapi-script');
  const win = getWin();
  if (!win.gapi) throw new Error('Google API loader unavailable.');

  await new Promise<void>((resolve) => {
    win.gapi!.load('picker', () => resolve());
  });

  if (!win.google?.picker) {
    throw new Error('Google Picker library failed to load.');
  }

  const docs = await new Promise<Array<{ id: string; name: string; mimeType: string }>>(
    (resolve, reject) => {
      const builder = new win.google!.picker.PickerBuilder();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const b = builder as any;
      b.addView(win.google!.picker.ViewId.DOCS);
      if (multiple) {
        b.enableFeature(win.google!.picker.Feature.MULTISELECT_ENABLED);
      }
      b.setOAuthToken(token)
        .setDeveloperKey(config.googleApiKey)
        .setCallback(
          (data: { action: string; docs?: Array<{ id: string; name: string; mimeType: string }> }) => {
            if (data.action === win.google!.picker.Action.PICKED && data.docs) {
              resolve(data.docs);
            } else if (data.action === win.google!.picker.Action.CANCEL) {
              reject(new Error('Google Drive selection cancelled.'));
            }
          }
        );
      b.build().setVisible(true);
    }
  );

  const files: File[] = [];
  for (const doc of docs) {
    const resp = await fetch(
      `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(doc.id)}?alt=media`,
      { headers: { Authorization: `Bearer ${token}` } }
    );
    if (!resp.ok) {
      throw new Error(`Failed to download "${doc.name}" from Google Drive.`);
    }
    const blob = await resp.blob();
    files.push(new File([blob], doc.name, { type: doc.mimeType || blob.type }));
  }

  return files;
}

export async function uploadArtifactToGoogleDrive(
  config: CloudConfig,
  filename: string,
  mimeType: string,
  data: Uint8Array
): Promise<{ id: string; name: string }> {
  if (!config.googleClientId) {
    throw new Error('Configure Google Client ID in Cloud Settings first.');
  }

  const token = await requestGoogleAccessToken(
    config.googleClientId,
    'https://www.googleapis.com/auth/drive.file'
  );

  const metadata = { name: filename, mimeType };
  const form = new FormData();
  form.append(
    'metadata',
    new Blob([JSON.stringify(metadata)], { type: 'application/json' })
  );
  const copy = new Uint8Array(data);
  form.append('file', new Blob([copy.buffer], { type: mimeType }));

  const resp = await fetch(
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart',
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: form,
    }
  );
  if (!resp.ok) {
    throw new Error(`Google Drive upload failed (HTTP ${resp.status}).`);
  }
  return (await resp.json()) as { id: string; name: string };
}

export async function pickFilesFromDropbox(
  config: CloudConfig,
  multiple: boolean,
  extensions: string[]
): Promise<File[]> {
  if (!config.dropboxAppKey) {
    throw new Error('Configure Dropbox App Key in Cloud Settings first.');
  }

  await loadScriptOnce('https://www.dropbox.com/static/api/2/dropins.js', 'ff-dropbox-script');
  const win = getWin();
  if (!win.Dropbox) throw new Error('Dropbox Drop-ins failed to load.');
  win.Dropbox.appKey = config.dropboxAppKey;

  const chosen = await new Promise<Array<{ link: string; name: string }>>((resolve, reject) => {
    win.Dropbox!.choose({
      linkType: 'direct',
      multiselect: multiple,
      extensions: extensions.length > 0 ? extensions : undefined,
      success: (files) => resolve(files),
      cancel: () => reject(new Error('Dropbox selection cancelled.')),
    });
  });

  const downloaded: File[] = [];
  for (const item of chosen) {
    const resp = await fetch(item.link);
    if (!resp.ok) {
      throw new Error(`Failed to fetch "${item.name}" from Dropbox.`);
    }
    const blob = await resp.blob();
    downloaded.push(new File([blob], item.name, { type: blob.type }));
  }
  return downloaded;
}

export async function saveArtifactToDropbox(
  config: CloudConfig,
  filename: string,
  mimeType: string,
  data: Uint8Array
): Promise<void> {
  if (!config.dropboxAppKey) {
    throw new Error('Configure Dropbox App Key in Cloud Settings first.');
  }

  await loadScriptOnce('https://www.dropbox.com/static/api/2/dropins.js', 'ff-dropbox-script');
  const win = getWin();
  if (!win.Dropbox) throw new Error('Dropbox Drop-ins failed to load.');
  win.Dropbox.appKey = config.dropboxAppKey;

  const copy = new Uint8Array(data);
  const blobUrl = URL.createObjectURL(new Blob([copy.buffer], { type: mimeType }));

  try {
    await new Promise<void>((resolve, reject) => {
      win.Dropbox!.save({
        files: [{ url: blobUrl, filename }],
        success: () => resolve(),
        error: (msg) => reject(new Error(msg || 'Dropbox save failed.')),
      });
    });
  } finally {
    setTimeout(() => URL.revokeObjectURL(blobUrl), 5000);
  }
}
