import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { formatMoney, Money } from './money';

describe('formatMoney', () => {
  it('shows shillings, with cents only when there are any', () => {
    expect(formatMoney(125500)).toBe('KES 125,500');
    expect(formatMoney(1250.5)).toBe('KES 1,250.50');
    expect(formatMoney(0)).toBe('KES 0');
  });

  it('marks negative amounts, and positive ones on request', () => {
    expect(formatMoney(-27000)).toBe('−KES 27,000');
    expect(formatMoney(12000, { signed: true })).toBe('+KES 12,000');
    expect(formatMoney(0, { signed: true })).toBe('KES 0');
    expect(formatMoney(-0.001)).toBe('KES 0');
  });

  it('takes fixed decimals and can leave out the currency', () => {
    expect(formatMoney(4150, { decimals: 2, currency: false })).toBe('4,150.00');
    expect(formatMoney(4150.75, { decimals: 0 })).toBe('KES 4,151');
  });
});

describe('Money', () => {
  it('renders the figure', () => {
    render(<Money amount={6955} />);

    expect(screen.getByText('KES 6,955')).toHaveClass('tabular-nums');
  });

  it.each([null, undefined, Number.NaN])('shows a dash, not zero, for %s', (amount) => {
    render(<Money amount={amount} />);

    expect(screen.getByText('—')).toBeInTheDocument();
  });
});
