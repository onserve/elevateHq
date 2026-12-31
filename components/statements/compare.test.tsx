import { screen, within } from '@testing-library/react';
import { http } from 'msw/http';
import { beforeEach, describe, expect, it } from 'vitest';
import { FeaturesProvider } from '@/components/providers/features-provider';
import type { Comparison } from '@/lib/api/service/compare-service';
import { apiUrl } from '@/test/api';
import { apiError, apiOk } from '@/test/msw/responses';
import { server } from '@/test/msw/server';
import { renderWithProviders } from '@/test/render';
import { testSession } from '@/test/session';
import { StatementsView } from './statements-view';

const account = (accountId: string, name: string, importedLines: number) => ({
  accountId,
  name,
  type: 'BANK' as const,
  in: 1000,
  out: 400,
  spent: 300,
  importedLines,
  linesToReview: importedLines ? 0 : 2,
  linesInOtherCurrency: 0,
  fees: { amount: 55, charges: 3 },
  closingBalance: 9000,
  closingBalanceOn: '2026-11-30',
});

const comparison: Comparison = {
  month: '2026-11',
  months: ['2026-11', '2026-10'],
  currency: 'KES',
  accounts: [account('a', 'Salary', 4), account('b', 'M-Pesa', 0)],
  spending: [{ name: 'Fees', amounts: [55, 0] }],
};

beforeEach(() => {
  server.use(
    http.get(apiUrl('/google/status'), () => apiOk({ status: 'CONNECTED' })),
    http.get(apiUrl('/accounts'), () =>
      apiOk({
        groups: [
          {
            type: 'BANK',
            accounts: [
              { id: 'a', displayName: 'Salary', statements: [{ id: 's', status: 'COMPLETED' }] },
              { id: 'b', displayName: 'M-Pesa', statements: [] },
            ],
          },
        ],
      }),
    ),
    http.get(apiUrl('/documents'), () => apiOk({ content: [], totalElements: 0, totalPages: 0 })),
  );
});

const show = (overview = true, compare?: string[]) =>
  renderWithProviders(
    <FeaturesProvider features={{ projects: false, tasks: false, overview }}>
      <StatementsView compare={compare} />
    </FeaturesProvider>,
    { session: testSession() },
  );

describe('comparing accounts', () => {
  it('shows no tick boxes or bar with the overview flag off', async () => {
    show(false, ['a', 'b']);
    await screen.findByRole('heading', { name: 'Salary' });
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
    expect(screen.queryByText(/Comparing/)).not.toBeInTheDocument();
  });

  it('goes through the three states, shows the figures, and clears', async () => {
    let asked = '';
    server.use(
      http.get(apiUrl('/finance/compare'), ({ request }) => {
        asked = new URL(request.url).search;
        return apiOk(comparison);
      }),
    );
    const { user } = show();
    expect(await screen.findByText(/on two or more accounts/)).toBeInTheDocument();
    await user.click(screen.getByRole('checkbox', { name: 'Compare Salary' }));
    expect(screen.getByText('Pick one more account to compare with Salary.')).toBeInTheDocument();
    await user.click(screen.getByRole('checkbox', { name: 'Compare M-Pesa' }));
    expect(screen.getByText('Comparing Salary and M-Pesa')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'See fees and differences' }));
    const panel = await screen.findByRole('region', { name: 'Fees and differences' });
    expect(asked).toBe('?accountIds=a&accountIds=b');
    expect(within(panel).getByRole('row', { name: /^Came in/ })).toHaveTextContent('1,000—');
    expect(within(panel).getByText('M-Pesa has nothing imported for November 2026.')).toBeInTheDocument();

    await user.selectOptions(within(panel).getByRole('combobox', { name: 'Month' }), '2026-10');
    await screen.findByRole('region', { name: 'Fees and differences' });
    expect(asked).toContain('month=2026-10');

    await user.click(screen.getByRole('button', { name: 'Clear' }));
    expect(screen.queryByRole('region', { name: 'Fees and differences' })).not.toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: 'Compare Salary' })).not.toBeChecked();
  });

  it.each([
    [404, 'Account not found', 'One of these accounts was not found. Clear and pick again.'],
    [400, 'The accounts are not in one currency', 'The accounts are not in one currency'],
  ])('says why a comparison was refused (%i)', async (status, message, shown) => {
    server.use(http.get(apiUrl('/finance/compare'), () => apiError(status, message)));
    show(true, ['a', 'b']);
    expect(await screen.findByText(shown)).toBeInTheDocument();
  });
});
