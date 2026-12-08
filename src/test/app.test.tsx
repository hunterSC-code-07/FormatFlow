import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { App } from '../App';

describe('FormatFlow App UI', () => {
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
});
