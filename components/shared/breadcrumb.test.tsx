import { render, screen } from '@testing-library/react';
import { ArrowLeft } from 'lucide-react';
import { describe, expect, it } from 'vitest';
import { Breadcrumb } from './breadcrumb';

describe('Breadcrumb', () => {
  it('links the earlier pages and marks a last item without a link as current', () => {
    render(
      <Breadcrumb
        items={[
          { label: 'Statements', href: '/statements', icon: ArrowLeft },
          { label: 'Fintech' },
          { label: 'November 2026' },
        ]}
      />,
    );

    expect(screen.getByRole('navigation', { name: 'Breadcrumb' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Statements' })).toHaveAttribute('href', '/statements');
    expect(screen.getAllByRole('link')).toHaveLength(1);
    expect(screen.getByText('November 2026')).toHaveAttribute('aria-current', 'page');
    expect(screen.getByText('Fintech')).not.toHaveAttribute('aria-current');
  });

  it('keeps a single item with an href as a link back', () => {
    const { container } = render(
      <Breadcrumb items={[{ label: 'Statements', href: '/statements', icon: ArrowLeft }]} />,
    );

    expect(screen.getByRole('link', { name: 'Statements' })).toHaveAttribute('href', '/statements');
    expect(container.querySelector('[aria-current]')).toBeNull();
    expect(container.querySelectorAll('svg')).toHaveLength(1);
  });
});
