import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { PageHeader } from './page-header';

describe('PageHeader', () => {
  it('shows the title as the page heading, the subtitle and the actions', () => {
    render(
      <PageHeader
        title="Statements"
        subtitle="Every statement."
        actions={<button>Upload a statement</button>}
      />,
    );

    expect(screen.getByRole('heading', { level: 1, name: 'Statements' })).toBeInTheDocument();
    expect(screen.getByText('Every statement.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Upload a statement' })).toBeInTheDocument();
  });

  it('works with a title alone', () => {
    const { container } = render(<PageHeader title="Goals" />);

    expect(container.querySelector('p')).toBeNull();
    expect(screen.getByRole('heading', { name: 'Goals' })).toBeInTheDocument();
  });
});
