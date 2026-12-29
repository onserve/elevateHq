import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { StatusPill } from './status-pill';

describe('StatusPill', () => {
  it('shows its words, neutral by default', () => {
    render(<StatusPill>Reading</StatusPill>);

    expect(screen.getByText('Reading')).toHaveAttribute('data-tone', 'neutral');
  });

  it('takes a tone and extra classes', () => {
    render(
      <StatusPill tone="success" className="uppercase">
        Processed
      </StatusPill>,
    );

    expect(screen.getByText('Processed')).toHaveClass(
      'uppercase',
      'bg-emerald-100',
      'dark:bg-emerald-950',
    );
  });
});
