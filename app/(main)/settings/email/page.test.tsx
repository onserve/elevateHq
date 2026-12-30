import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import Page from './page';

vi.mock('@/components/settings/email-statements', () => ({ EmailStatements: () => null }));

describe('Statements by email page', () => {
  it('says which statements are read and how often new ones are checked for', () => {
    render(<Page />);

    expect(
      screen.getByText(/We'll read your last 3 statements, then new ones as they arrive\./),
    ).toHaveTextContent('We check for new ones every 6 hours.');
  });
});
