import { screen, within } from '@testing-library/react';
import { http } from 'msw/http';
import { notFound } from 'next/navigation';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getFeatures } from '@/lib/api/service/feature-service';
import type { FinanceLine } from '@/lib/api/service/overview-service';
import { apiUrl } from '@/test/api';
import { apiError, apiOk } from '@/test/msw/responses';
import { server } from '@/test/msw/server';
import { renderWithProviders } from '@/test/render';
import { setTestSession, testSession } from '@/test/session';
import TransactionsPage from './page';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ refresh: vi.fn() }),
  notFound: vi.fn(() => {
    throw new Error('not found');
  }),
}));
vi.mock('@/lib/api/service/feature-service', async () => {
  const { notFound: missing } = await import('next/navigation');
  const getFeatures = vi.fn();
  return {
    getFeatures,
    requireFeature: async (name: string) => {
      if (!(await getFeatures())[name]) missing();
    },
  };
});

const line = (more: Partial<FinanceLine>): FinanceLine => ({
  id: 'x',
  description: 'x',
  amount: 100,
  currency: 'KES',
  date: '2026-11-05',
  direction: 'OUT',
  kind: 'SPENDING',
  category: '',
  ...more,
});

let asked: URLSearchParams | undefined;
function api(content: FinanceLine[]) {
  server.use(
    http.get(apiUrl('/finance'), ({ request }) => {
      asked = new URL(request.url).searchParams;
      return apiOk({ content, totalPages: 1, totalElements: content.length });
    }),
    http.get(apiUrl('/finance/summary'), () => apiOk({ month: '2026-11', months: ['2026-11'] })),
  );
}

const show = async (params: Record<string, string> = {}) =>
  renderWithProviders(await TransactionsPage({ searchParams: Promise.resolve(params) }), { session: testSession() });

describe('/finance/transactions', () => {
  beforeEach(() => {
    asked = undefined;
    setTestSession(testSession());
    vi.mocked(getFeatures).mockResolvedValue({ projects: false, tasks: false, overview: true });
  });

  it('lists in KES, changes only typed entries and totals nothing', async () => {
    api([
      line({ id: '1', description: 'Rent', amount: 18000, statementId: 's1', accountName: 'M-Pesa' }),
      line({ id: '2', description: 'Lunch', currency: 'USD' }),
    ]);
    await show();

    const [rent, lunch] = within(screen.getByRole('list', { name: 'Transactions' })).getAllByRole('listitem');
    expect(rent).toHaveTextContent('−KES 18,000');
    expect(within(rent).getByRole('link', { name: 'Open the statement with Rent' })).toHaveAttribute('href', '/statements/s1');
    expect(within(rent).queryByRole('button')).not.toBeInTheDocument();
    expect(lunch).toHaveTextContent('−USD 100');
    expect(within(lunch).getByRole('button', { name: 'Edit Lunch' })).toBeInTheDocument();
    expect(screen.queryByText(/total|18,100/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /add/i })).not.toBeInTheDocument();
  });

  it('passes on a month and kind, and drops bad ones', async () => {
    api([]);
    await show({ month: '2026-11', kind: 'MOVED', page: '2' });
    expect([asked?.get('month'), asked?.get('kind'), asked?.get('page')]).toEqual(['2026-11', 'MOVED', '2']);
    expect(screen.getByText('No transactions found.')).toBeInTheDocument();

    await show({ month: '2026-13', kind: 'constructor', page: '-1' });
    expect([asked?.get('month'), asked?.get('kind'), asked?.get('page')]).toEqual([null, null, '0']);
  });

  it('says when a typed entry is gone or not the user’s', async () => {
    api([line({ id: '2', description: 'Lunch' })]);
    server.use(http.get(apiUrl('/finance/2'), () => apiError(404, 'Not found')));
    const { user } = await show();

    await user.click(screen.getByRole('button', { name: 'Edit Lunch' }));

    expect(await screen.findByRole('alert', {}, { timeout: 5000 })).toHaveTextContent('could not be loaded');
  });

  it('is not there while the overview flag is off', async () => {
    vi.mocked(getFeatures).mockResolvedValue({ projects: false, tasks: false });

    await expect(TransactionsPage({ searchParams: Promise.resolve({}) })).rejects.toThrow('not found');
    expect(notFound).toHaveBeenCalled();
  });
});
