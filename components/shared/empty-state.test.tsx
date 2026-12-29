import { render, screen } from '@testing-library/react';
import { FileText } from 'lucide-react';
import { describe, expect, it } from 'vitest';
import { EmptyState } from './empty-state';

describe('EmptyState', () => {
  it('shows the title, description and action', () => {
    render(
      <EmptyState
        icon={FileText}
        title="No statements yet"
        description="Upload one to start."
        action={<button>Upload a statement</button>}
      />,
    );

    expect(screen.getByText('No statements yet')).toBeInTheDocument();
    expect(screen.getByText('Upload one to start.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Upload a statement' })).toBeInTheDocument();
  });
});
