export interface TauriRuntimeInfo {
  app_name: string;
  version: string;
  os: string;
  arch: string;
  offline_capable: boolean;
}

interface TauriInternals {
  invoke: <T = unknown>(cmd: string, args?: Record<string, unknown>) => Promise<T>;
}

function getTauriInternals(): TauriInternals | null {
  if (typeof window === 'undefined') return null;
  const win = window as Window & { __TAURI_INTERNALS__?: TauriInternals };
  return win.__TAURI_INTERNALS__ ?? null;
}

export function isTauriDesktopOrMobile(): boolean {
  return getTauriInternals() !== null;
}

export async function getNativeRuntimeInfo(): Promise<TauriRuntimeInfo | null> {
  const tauri = getTauriInternals();
  if (!tauri) return null;
  try {
    return await tauri.invoke<TauriRuntimeInfo>('get_runtime_info');
  } catch {
    return null;
  }
}

export async function saveBytesNative(path: string, data: Uint8Array): Promise<number> {
  const tauri = getTauriInternals();
  if (!tauri) {
    throw new Error('Native filesystem save is only available inside the Tauri app.');
  }
  return tauri.invoke<number>('write_output_bytes', {
    path,
    bytes: Array.from(data),
  });
}
