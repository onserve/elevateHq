import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { KindPill } from './kind-pill';
import { KINDS, type MoneyKind } from './kinds';

describe('KindPill', () => {
  it('covers the six kinds and Not sure yet', () => {
    expect(Object.values(KINDS).map((kind) => kind.label)).toEqual([
      'Income',
      'Spending',
      'Saved',
      'Loan',
      'Group money',
      'Moved',
      'Not sure yet',
    ]);
  });

  it.each(Object.keys(KINDS) as MoneyKind[])(
    'names %s in words, with light and dark colours',
    (kind) => {
      const { container } = render(<KindPill kind={kind} />);

      // The name is visible text, so the colour is never the only signal.
      const pill = screen.getByText(KINDS[kind].label);
      expect(pill).toHaveAttribute('data-kind', kind);
      expect(pill.className).toContain('dark:bg-');
      expect(pill.className).toContain('dark:text-');
      expect(KINDS[kind].swatch).toContain('dark:bg-');
      expect(container.querySelector('[aria-hidden="true"]')).toBeInTheDocument();
    },
  );
});
