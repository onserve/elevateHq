import { render, screen } from '@testing-library/react';
import { FileText } from 'lucide-react';
import { describe, expect, it } from 'vitest';
import { Breadcrumb } from './breadcrumb';

describe('Breadcrumb', () => {
  it('links the earlier pages and marks the last as current', () => {
    render(
      <Breadcrumb
        items={[
          { label: 'Statements', href: '/statements', icon: FileText },
          { label: 'Fintech' },
          { label: 'November 2026', href: '/statements/1' },
        ]}
      />,
    );

    expect(screen.getByRole('navigation', { name: 'Breadcrumb' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Statements' })).toHaveAttribute('href', '/statements');
    expect(screen.getAllByRole('link')).toHaveLength(1);
    expect(screen.getByText('November 2026')).toHaveAttribute('aria-current', 'page');
    expect(screen.getByText('Fintech')).not.toHaveAttribute('aria-current');
  });
});
