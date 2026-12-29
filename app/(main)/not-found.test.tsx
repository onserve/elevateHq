import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import UnknownPage from './[...rest]/page';
import NotFound from './not-found';

const notFound = vi.hoisted(() => vi.fn());
vi.mock('next/navigation', async (importOriginal) => ({
  ...(await importOriginal<typeof import('next/navigation')>()),
  notFound,
}));

describe('not-found page', () => {
  it('says the page is missing and links back to the dashboard', () => {
    render(<NotFound />);

    expect(screen.getByRole('heading', { level: 1, name: 'Page not found' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to Dashboard' })).toHaveAttribute('href', '/dashboard');
  });

  it('is what an unknown URL renders', () => {
    UnknownPage();

    expect(notFound).toHaveBeenCalledOnce();
  });
});
