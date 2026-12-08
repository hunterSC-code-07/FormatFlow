import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { App } from '../App';

describe('FormatFlow App UI', () => {
  it('renders home page with FormatFlow branding and live tools', () => {
    render(<App />);
    expect(screen.getByText(/Every PDF & Image Tool\./i)).toBeInTheDocument();
    expect(screen.getByText('Merge PDF')).toBeInTheDocument();
    expect(screen.getByText('Compress Image')).toBeInTheDocument();
    expect(screen.getByText('Custom Workflows')).toBeInTheDocument();
  });
});
