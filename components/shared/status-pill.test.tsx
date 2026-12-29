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

  it('has a brand tone with light and dark colours', () => {
    render(<StatusPill tone="brand">Fintech</StatusPill>);

    expect(screen.getByText('Fintech')).toHaveClass(
      'bg-[#e6efea]',
      'text-[#005d2d]',
      'dark:bg-[#005d2d]/40',
      'dark:text-[#a9d5bd]',
    );
  });

  it('has an outlined tone that follows the theme', () => {
    render(<StatusPill tone="outline">Not yet</StatusPill>);

    expect(screen.getByText('Not yet')).toHaveClass(
      'border',
      'border-border',
      'bg-background',
      'text-muted-foreground',
    );
  });
});
