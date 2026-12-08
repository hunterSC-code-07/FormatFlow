export interface GatewayHealth {
  online: boolean;
  url: string;
  region?: string;
  error?: string;
}

export interface ApiKeySummary {
  id: string;
  name: string;
  key_prefix: string;
  api_key?: string;
  scopes: string[];
  rate_limit_rpm: number;
  request_count: number;
  revoked: boolean;
  created_at: number;
}

export interface TeamMember {
  id: string;
  name: string;
  email: string;
  role: 'owner' | 'admin' | 'member' | 'viewer';
  status: string;
  created_at: number;
}

export interface CorporatePresets {
  watermark_text: string;
  watermark_color: string;
  watermark_opacity: number;
  standard_resize_width: number;
  page_number_format: 'number' | 'page-of-total';
  page_number_position: 'bottom-center' | 'bottom-left' | 'bottom-right' | 'top-center';
  processing_region: 'local-only' | 'us-east' | 'eu-frankfurt' | 'ap-singapore';
}

export interface SsoConfig {
  enabled: boolean;
  provider_name: string;
  issuer_url: string;
  client_id: string;
  allowed_domain: string;
  enforce_sso: boolean;
}

const GATEWAY_URL_KEY = 'formatflow_gateway_url';
const PRESETS_LOCAL_KEY = 'formatflow_corporate_presets_v1';

export const DEFAULT_CORPORATE_PRESETS: CorporatePresets = {
  watermark_text: 'CONFIDENTIAL',
  watermark_color: '#3b82f6',
  watermark_opacity: 0.25,
  standard_resize_width: 1600,
  page_number_format: 'page-of-total',
  page_number_position: 'bottom-center',
  processing_region: 'local-only',
};

export function getGatewayBaseUrl(): string {
  try {
    const saved = localStorage.getItem(GATEWAY_URL_KEY);
    if (saved && saved.trim()) return saved.trim().replace(/\/+$/, '');
  } catch {
    // ignore
  }
  const envUrl = import.meta.env.VITE_GATEWAY_API_URL as string | undefined;
  return (envUrl?.trim() || 'http://localhost:8080').replace(/\/+$/, '');
}

export function setGatewayBaseUrl(url: string): string {
  const normalized = url.trim().replace(/\/+$/, '') || 'http://localhost:8080';
  try {
    localStorage.setItem(GATEWAY_URL_KEY, normalized);
  } catch {
    // ignore
  }
  return normalized;
}

export function getLocalCorporatePresets(): CorporatePresets {
  try {
    const raw = localStorage.getItem(PRESETS_LOCAL_KEY);
    if (!raw) return DEFAULT_CORPORATE_PRESETS;
    return { ...DEFAULT_CORPORATE_PRESETS, ...(JSON.parse(raw) as Partial<CorporatePresets>) };
  } catch {
    return DEFAULT_CORPORATE_PRESETS;
  }
}

export function saveLocalCorporatePresets(presets: CorporatePresets): void {
  try {
    localStorage.setItem(PRESETS_LOCAL_KEY, JSON.stringify(presets));
  } catch {
    // ignore
  }
}

export async function fetchGatewayHealth(
  baseUrl = getGatewayBaseUrl()
): Promise<GatewayHealth> {
  try {
    const resp = await fetch(`${baseUrl}/api/v1/health`, {
      signal: AbortSignal.timeout(3000),
    });
    if (!resp.ok) {
      return { online: false, url: baseUrl, error: `HTTP ${resp.status}` };
    }
    const data = (await resp.json()) as { region?: string };
    return { online: true, url: baseUrl, region: data.region };
  } catch (err) {
    return {
      online: false,
      url: baseUrl,
      error: err instanceof Error ? err.message : 'Gateway unreachable',
    };
  }
}

async function gwFetch<T>(path: string, init?: RequestInit, baseUrl = getGatewayBaseUrl()): Promise<T> {
  const resp = await fetch(`${baseUrl}${path}`, init);
  if (!resp.ok) {
    let detail = `Gateway error (HTTP ${resp.status})`;
    try {
      const json = (await resp.json()) as { detail?: string };
      if (json.detail) detail = json.detail;
    } catch {
      // ignore
    }
    throw new Error(detail);
  }
  return (await resp.json()) as T;
}

export async function listApiKeys(): Promise<ApiKeySummary[]> {
  const res = await gwFetch<{ keys: ApiKeySummary[] }>('/api/v1/keys');
  return res.keys;
}

export async function createApiKey(
  name: string,
  scopes: string[],
  rateLimitRpm: number
): Promise<ApiKeySummary> {
  return gwFetch<ApiKeySummary>('/api/v1/keys', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name, scopes, rate_limit_rpm: rateLimitRpm }),
  });
}

export async function revokeApiKey(keyId: string): Promise<void> {
  await gwFetch(`/api/v1/keys/${keyId}`, { method: 'DELETE' });
}

export async function testPublicToolsEndpoint(
  apiKey: string,
  baseUrl = getGatewayBaseUrl()
): Promise<unknown> {
  return gwFetch('/v1/tools', { headers: { 'X-API-Key': apiKey } }, baseUrl);
}

export async function listTeamMembers(): Promise<TeamMember[]> {
  const res = await gwFetch<{ members: TeamMember[] }>('/api/v1/enterprise/team');
  return res.members;
}

export async function inviteTeamMember(
  name: string,
  email: string,
  role: TeamMember['role']
): Promise<TeamMember> {
  return gwFetch<TeamMember>('/api/v1/enterprise/team', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name, email, role }),
  });
}

export async function updateTeamMemberRole(
  memberId: string,
  role: TeamMember['role']
): Promise<void> {
  await gwFetch(`/api/v1/enterprise/team/${memberId}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ role }),
  });
}

export async function removeTeamMember(memberId: string): Promise<void> {
  await gwFetch(`/api/v1/enterprise/team/${memberId}`, { method: 'DELETE' });
}

export async function fetchCorporatePresets(): Promise<CorporatePresets> {
  const remote = await gwFetch<CorporatePresets>('/api/v1/enterprise/presets');
  saveLocalCorporatePresets(remote);
  return remote;
}

export async function updateCorporatePresets(presets: CorporatePresets): Promise<CorporatePresets> {
  saveLocalCorporatePresets(presets);
  return gwFetch<CorporatePresets>('/api/v1/enterprise/presets', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(presets),
  });
}

export async function fetchSsoConfig(): Promise<SsoConfig> {
  return gwFetch<SsoConfig>('/api/v1/enterprise/sso');
}

export async function updateSsoConfig(config: SsoConfig): Promise<SsoConfig> {
  return gwFetch<SsoConfig>('/api/v1/enterprise/sso', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(config),
  });
}

export async function buildSsoAuthorizeUrl(
  redirectUri: string
): Promise<{ authorize_url: string; state: string; code_challenge_method: string }> {
  return gwFetch('/api/v1/enterprise/sso/authorize-url', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ redirect_uri: redirectUri }),
  });
}
