import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App';
import { IntroSplash } from '../components/IntroSplash';

describe('FormatFlow App UI', () => {
  afterEach(() => {
    vi.useRealTimers();
    sessionStorage.clear();
    delete (window as Window & { __TAURI_INTERNALS__?: unknown }).__TAURI_INTERNALS__;
  });

  it('renders studio directory and opens Ctrl+K command palette', () => {
    render(<App />);
    expect(screen.getByText(/Document & image processing without the bloat\./i)).toBeInTheDocument();
    expect(screen.getByText('Merge PDF')).toBeInTheDocument();
    expect(screen.getByText('Compress Image')).toBeInTheDocument();
    expect(screen.getByText('Custom Workflows')).toBeInTheDocument();

    fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
    expect(
      screen.getByPlaceholderText(/Jump to tool or format/i)
    ).toBeInTheDocument();
  });

  it('plays and dismisses the FormatFlow intro splash when running inside Tauri', () => {
    vi.useFakeTimers();
    (window as Window & { __TAURI_INTERNALS__?: unknown }).__TAURI_INTERNALS__ = {
      invoke: vi.fn(),
    };
    const onComplete = vi.fn();

    render(<IntroSplash onComplete={onComplete} />);
    expect(screen.getByRole('status', { name: /FormatFlow starting/i })).toBeInTheDocument();
    expect(screen.getByText('FormatFlow')).toBeInTheDocument();
    expect(screen.getByText(/Document & Image Studio/i)).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(1800);
    });
    expect(onComplete).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('status', { name: /FormatFlow starting/i })).not.toBeInTheDocument();
  });
});
