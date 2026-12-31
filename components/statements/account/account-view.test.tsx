import { configure, screen, waitFor, within } from '@testing-library/react';
import { HttpResponse } from 'msw';
import { http } from 'msw/http';
import { describe, expect, it, vi } from 'vitest';
import type { AccountPage } from '@/lib/api/service/account-service';
import { apiUrl } from '@/test/api';
import { apiError, apiOk } from '@/test/msw/responses';
import { server } from '@/test/msw/server';
import { renderWithProviders } from '@/test/render';
import { testSession } from '@/test/session';
import { AccountView } from './account-view';

configure({ asyncUtilTimeout: 5000 });
vi.setConfig({ testTimeout: 20_000 });

const page = (extra: Partial<AccountPage> = {}): AccountPage => ({
  account: {
    id: 'a1',
    type: 'FINTECH',
    displayName: 'M-Pesa ••7712',
    nameOnStatement: 'M-PESA',
    latestClosingBalance: 37000,
    latestClosingDate: '2026-11-30',
    statements: [
      {
        id: 'nov',
        status: 'COMPLETED',
        sourceChannel: 'GMAIL',
        periodStart: '2026-11-01',
        periodEnd: '2026-11-30',
        uploadedDate: '2026-12-02T08:00:00Z',
        closingBalance: 37000,
        confidenceScore: 0.97,
      },
    ],
  },
  lines: 96,
  importedLines: 86,
  linesToReview: 10,
  nextToReview: 'nov',
  money: [
    {
      statementId: 'nov',
      lines: 96,
      importedLines: 86,
      linesToReview: 10,
      moneyIn: [
        { kind: 'INCOME', amount: 7500, lines: 1 },
        { kind: 'MOVED', amount: 10000, lines: 1 },
      ],
      moneyOut: [{ kind: 'SPENDING', amount: 21200, lines: 1 }],
      totalIn: 110500,
      totalOut: 73650,
      toReviewIn: 93000,
      toReviewOut: 52450,
    },
  ],
  continuity: { from: '2026-09-01', to: '2026-11-30', daysJoinUp: true, balancesJoinUp: true },
  senders: [{ id: 's', displayName: 'M-Pesa statements' }],
  vaultKeys: [{ id: 'k', label: 'M-Pesa (ID number)' }],
  ...extra,
});

function mock(data: AccountPage) {
  server.use(http.get(apiUrl('/accounts/a1'), () => apiOk(data)));
  server.use(http.get(apiUrl('/accounts/a1/findings'), () => apiOk({ repeating: [] })));
}

const show = () => renderWithProviders(<AccountView accountId="a1" />, { session: testSession() });

describe('AccountView', () => {
  it('shows the header, review strip, statements and about', async () => {
    mock(page());
    show();

    expect(await screen.findByRole('heading', { level: 1, name: 'M-Pesa ••7712' })).toBeInTheDocument();
    expect(screen.getByText('86 of 96', { selector: 'dd' })).toBeInTheDocument();
    expect(screen.getByText('1, Sept to Nov')).toBeInTheDocument();
    expect(screen.getByText('Sept to Nov joins up, no missing days')).toBeInTheDocument();
    expect(screen.getByText('November 2026 has 10 lines to review.')).toBeInTheDocument();
    const reviews = screen.getAllByRole('link', { name: 'Review November 2026' });
    expect(reviews.map((link) => link.getAttribute('href'))).toEqual(['/statements/nov', '/statements/nov']);
    const about = screen.getByRole('region', { name: 'About this account' });
    expect(within(about).getByText('Gmail, from M-Pesa statements')).toBeInTheDocument();
    expect(within(about).getByText('M-Pesa (ID number), from your vault')).toBeInTheDocument();
  });

  it('hides moved money from the chart on request', async () => {
    mock(page());
    const { user } = show();

    const bar = await screen.findByRole('img', { name: /^November 2026, money in: KES 110,500\./ });
    expect(bar).toHaveAccessibleName(/Moved 10,000, to review 93,000/);
    await user.click(screen.getByRole('checkbox', { name: 'Show money moved between your accounts' }));

    expect(bar).toHaveAccessibleName(/KES 100,500\. Income 7,500, to review 93,000\./);
  });

  it('says where days are missing and balances break', async () => {
    mock(
      page({
        continuity: {
          daysJoinUp: false,
          balancesJoinUp: false,
          missingDays: [{ from: '2026-10-01', to: '2026-10-05', days: 5 }],
          balanceBreaks: [{ statementId: 'nov', nextStatementId: 'gone' }],
        },
      }),
    );
    show();

    expect(await screen.findByText('Missing: 1 Oct to 5 Oct')).toBeInTheDocument();
    expect(screen.getByText('The balances don’t join up between November 2026 and a statement')).toBeInTheDocument();
  });

  it.each([
    ['2025-09-01', '2026-11-30', 'Sept 2025 to Nov 2026'],
    ['2025-11-01', '2026-11-30', 'Nov 2025 to Nov 2026'],
  ])('shows the years of a span from %s to %s', async (from, to, span) => {
    mock(page({ continuity: { from, to, daysJoinUp: true } }));
    show();

    expect(await screen.findByText(`${span} joins up, no missing days`)).toBeInTheDocument();
  });

  it('keeps the loaded account when a refetch fails', async () => {
    mock(page());
    const { queryClient } = show();
    await screen.findByRole('heading', { level: 1 });
    server.use(http.get(apiUrl('/accounts/a1'), () => HttpResponse.error()));

    await queryClient.refetchQueries({ queryKey: ['documents', 'account', 'a1'] });

    await waitFor(() => expect(queryClient.getQueryState(['documents', 'account', 'a1'])?.status).toBe('error'), {
      timeout: 15_000,
    });
    expect(screen.getByRole('heading', { level: 1, name: 'M-Pesa ••7712' })).toBeInTheDocument();
    expect(screen.queryByText('The account could not be loaded.')).not.toBeInTheDocument();
  });

  it('warns that labels reset when lines are only waiting for review', async () => {
    mock(page({ importedLines: 0, linesToReview: 1 }));
    let body: unknown;
    server.use(
      http.put(apiUrl('/accounts/a1/type'), async ({ request }) => {
        body = await request.json();
        return apiOk(page());
      }),
    );
    const { user } = show();

    await user.click(await screen.findByRole('button', { name: 'Change type' }));
    const dialog = screen.getByRole('dialog');
    await user.click(within(dialog).getByRole('radio', { name: 'Loan apps' }));
    expect(dialog).toHaveTextContent('This account has 1 line to review. Every line becomes Loan: labels are reset');
    await user.click(within(dialog).getByRole('button', { name: 'Change type' }));

    await waitFor(() => expect(body).toEqual({ type: 'LOAN' }));
  });

  it.each([404, 403])('says an account was not found (%i)', async (status) => {
    server.use(http.get(apiUrl('/accounts/a1'), () => apiError(status, 'Account not found')));
    show();

    expect(await screen.findByRole('alert')).toHaveTextContent('This account was not found.');
  });

  it('says when the account could not be loaded', async () => {
    server.use(http.get(apiUrl('/accounts/a1'), () => HttpResponse.error()));
    show();

    expect(await screen.findByRole('alert', {}, { timeout: 15_000 })).toHaveTextContent(
      'The account could not be loaded.',
    );
  });

  it('warns with the imported lines before changing to Loan, and sends the number', async () => {
    mock(page());
    let body: unknown;
    server.use(
      http.put(apiUrl('/accounts/a1/type'), async ({ request }) => {
        body = await request.json();
        return apiOk(page());
      }),
    );
    const { user } = show();

    await user.click(await screen.findByRole('button', { name: 'Change type' }));
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByRole('button', { name: 'Change type' })).toBeDisabled();
    await user.click(within(dialog).getByRole('radio', { name: 'Loan apps' }));
    expect(dialog).toHaveTextContent('This account has 86 imported lines and 10 lines to review. Every line becomes Loan');
    await user.click(within(dialog).getByRole('button', { name: 'Change type' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(body).toEqual({ type: 'LOAN', importedLines: 86 });
  });

  it('changes between other types without a warning, and shows a refusal', async () => {
    mock(page());
    let body: unknown;
    server.use(
      http.put(apiUrl('/accounts/a1/type'), async ({ request }) => {
        body = await request.json();
        return apiError(409, 'You already have this account under Banks.');
      }),
    );
    const { user } = show();

    await user.click(await screen.findByRole('button', { name: 'Change type' }));
    const dialog = screen.getByRole('dialog');
    await user.click(within(dialog).getByRole('radio', { name: 'Banks' }));
    expect(dialog).not.toHaveTextContent('imported lines');
    await user.click(within(dialog).getByRole('button', { name: 'Change type' }));

    expect(await within(dialog).findByRole('alert')).toHaveTextContent('You already have this account under Banks.');
    expect(body).toEqual({ type: 'BANK' });
  });
});
