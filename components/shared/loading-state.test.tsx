import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { LoadingState } from './loading-state';

describe('LoadingState', () => {
  it('announces that it is loading', () => {
    render(<LoadingState />);

    expect(screen.getByRole('status')).toHaveTextContent('Loading…');
  });

  it('takes its own words', () => {
    render(<LoadingState label="Loading statements…" />);

    expect(screen.getByRole('status')).toHaveTextContent('Loading statements…');
  });
});
