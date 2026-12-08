import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import {
  DEFAULT_CORPORATE_PRESETS,
  getGatewayBaseUrl,
  getLocalCorporatePresets,
  saveLocalCorporatePresets,
  setGatewayBaseUrl,
} from '../services/gatewayClient';
import { getNativeRuntimeInfo, isTauriDesktopOrMobile } from '../services/tauriBridge';
import { DeveloperApiPage } from '../pages/DeveloperApiPage';
import { EnterprisePage } from '../pages/EnterprisePage';

describe('Phase 4 Ecosystem & Enterprise', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
  });

  it('persists Gateway URL and Corporate Presets locally', () => {
    expect(getGatewayBaseUrl()).toBe('http://localhost:8080');
    setGatewayBaseUrl('http://127.0.0.1:9090///');
    expect(getGatewayBaseUrl()).toBe('http://127.0.0.1:9090');

    expect(getLocalCorporatePresets()).toEqual(DEFAULT_CORPORATE_PRESETS);
    saveLocalCorporatePresets({
      ...DEFAULT_CORPORATE_PRESETS,
      watermark_text: 'ACME CORP',
      processing_region: 'eu-frankfurt',
    });
    expect(getLocalCorporatePresets().watermark_text).toBe('ACME CORP');
    expect(getLocalCorporatePresets().processing_region).toBe('eu-frankfurt');
  });

  it('detects web browser vs Tauri runtime cleanly', async () => {
    expect(isTauriDesktopOrMobile()).toBe(false);
    expect(await getNativeRuntimeInfo()).toBeNull();
  });

  it('renders Developer API Portal and Enterprise Console pages', () => {
    const r1 = render(
      <MemoryRouter>
        <DeveloperApiPage />
      </MemoryRouter>
    );
    expect(screen.getByText('Developer API')).toBeInTheDocument();
    expect(screen.getByText('Issue API Key')).toBeInTheDocument();
    r1.unmount();

    const r2 = render(
      <MemoryRouter>
        <EnterprisePage />
      </MemoryRouter>
    );
    expect(screen.getByText(/Team, Presets & SSO Console/i)).toBeInTheDocument();
    expect(screen.getByText('Shared Presets & Region')).toBeInTheDocument();
    r2.unmount();
  });
});
