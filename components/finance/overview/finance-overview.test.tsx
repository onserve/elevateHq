import { screen, within } from '@testing-library/react';
import { http } from 'msw/http';
import { beforeEach, describe, expect, it } from 'vitest';
import type { IncomeRow, LoanCards, MonthSummary, MonthTotals, SpendingRow } from '@/lib/api/service/overview-service';
import { apiUrl } from '@/test/api';
import { apiError, apiOk } from '@/test/msw/responses';
import { server } from '@/test/msw/server';
import { renderWithProviders } from '@/test/render';
import { setTestSession, testSession } from '@/test/session';
import { FinanceOverview } from './finance-overview';

const summary: MonthSummary = {
  month: '2026-11',
  months: ['2026-11', '2026-10', '2026-09'],
  accounts: 7,
  otherDocuments: 0,
  earned: 125500,
  spent: 44061,
  saved: 18000,
  savingsPaidBack: 0,
  stillInAccounts: 51439,
  loanRepayments: 12000,
  moved: 48000,
  borrowed: 38000,
  groupMoneyIn: 43000,
  statementsAddUpTo: 254500,
  linesToReview: 0,
  notSure: { lines: 0, in: 0, out: 0 },
  leftOut: [],
  owed: { amount: 38300, loans: 2, loansNotKnown: 0 },
  groupMoney: { amount: 184000, groups: ['The Olals group'], groupsNotKnown: [] },
  averageSpent: { amount: 41500, months: 3 },
};

const row = (more: Partial<IncomeRow>): IncomeRow => ({
  name: 'x',
  amount: 1,
  costs: 0,
  net: 1,
  straightToSavings: [],
  ...more,
});
const income = [
  row({ incomeSourceType: 'EMPLOYMENT', amount: 94000 }),
  row({ incomeSourceType: 'GIG', amount: 19500 }),
  row({ name: 'Dividends', category: 'Dividends', amount: 12000 }),
];

const series: MonthTotals[] = ['06', '07', '08', '09', '10', '11'].map((m, i) => ({
  month: `2026-${m}`,
  imported: i > 0,
  earned: i === 5 ? 125500 : 113500,
  spent: i === 5 ? 44061 : 40000,
  moved: 48000,
  borrowed: i === 5 ? 38000 : 0,
  groupMoneyIn: 43000,
  statementsAddUpTo: i === 5 ? 254500 : 205000,
}));

const spending: SpendingRow[] = [
  { name: 'Rent', amount: 18000, accounts: [], work: [] },
  { name: 'Fees', amount: 1016, accounts: [{ name: 'Bank', amount: 366 }, { name: 'M-Pesa', amount: 650 }], work: [] },
];

const loan = { lenderType: 'OTHER' as const, costInMonth: 0, followedByAnother: false, timesRepaidOnTime: 0, status: 'ACTIVE' as const };
const cards: LoanCards = {
  month: '2026-11',
  costInMonth: 1300,
  costsNotKnown: 1,
  loans: [
    {
      ...loan,
      loanId: 'a',
      name: 'SHOFCO loan',
      borrowed: 30000,
      owed: 27300,
      costInMonth: 1300,
      nextPayment: { amount: 3200, on: '2026-12-25', expected: false },
      paidOut: { accountName: 'M-Pesa', amount: 30000, on: '2026-11-12' },
    },
    { ...loan, loanId: 'b', name: 'Table banking' },
    { ...loan, loanId: 'c', name: 'Loan app', status: 'PAID_OFF', timesRepaidOnTime: 4, limitChange: { from: 8000, to: 10000 } },
    { ...loan, loanId: 'd', name: 'Old loan app', status: 'PAID_OFF', followedByAnother: true },
  ],
};

let asked: (string | null)[] = [];
function api(data: Partial<MonthSummary> = {}, loans: LoanCards = cards) {
  server.use(
    http.get(apiUrl('/finance/loans'), () => apiOk(loans)),
    http.get(apiUrl('/finance/summary'), ({ request }) => {
      asked.push(new URL(request.url).searchParams.get('month'));
      return apiOk({ ...summary, ...data });
    }),
    http.get(apiUrl('/finance/breakdown'), ({ request }) => {
      asked.push(new URL(request.url).searchParams.get('month'));
      return apiOk({ month: '2026-11', series, income, spending });
    }),
  );
}

async function show(month?: string) {
  return renderWithProviders(await FinanceOverview({ month, groupsLink: true }), { session: testSession() });
}

describe('FinanceOverview', () => {
  beforeEach(() => {
    asked = [];
    setTestSession(testSession());
  });

  it('shows the month, the five figures and what is not counted', async () => {
    api();
    await show();

    expect(screen.getByText('November across 7 accounts, sorted into your money cycles.')).toBeInTheDocument();
    const figures = screen.getByRole('region', { name: 'November figures' });
    for (const text of [
      'KES 125,500',
      'Salary, gigs and dividends',
      'KES 44,061',
      '3-month average 41,500',
      'KES 18,000',
      'KES 38,300',
      'On 2 loans, as of now',
      'KES 184,000',
      'The Olals group’s, not yours',
    ]) {
      expect(within(figures).getByText(text)).toBeInTheDocument();
    }
    expect(figures).toHaveTextContent(
      'Not counted as earned or spent: 48,000 moved between your accounts and 38,000 you borrowed.',
    );
    expect(figures).not.toHaveTextContent('still to review');
    // The breakdown is asked for the month the summary chose.
    expect(asked).toEqual([null, '2026-11']);
    const months = within(screen.getByRole('navigation', { name: 'Month' })).getAllByRole('link');
    expect(months.map((l) => l.textContent)).toEqual(['October', 'November']);
    expect(months[0]).toHaveAttribute('href', '/finance?month=2026-10');
    expect(months[1]).toHaveAttribute('aria-current', 'page');
  });

  it('says what is missing from the figures', async () => {
    api({
      moved: 0,
      borrowed: 0,
      linesToReview: 3,
      notSure: { lines: 1, in: 500, out: 0 },
      leftOut: [{ name: 'Dollar account', currency: 'USD' }],
      groupMoney: { groups: ['Chama'], groupsNotKnown: ['Chama'] },
      owed: { amount: 0, loans: 0, loansNotKnown: 1 },
    });
    await show('2026-11');

    const figures = screen.getByRole('region', { name: 'November figures' });
    expect(figures).not.toHaveTextContent('Not counted as earned');
    expect(figures).toHaveTextContent('3 lines are still to review and not counted.');
    expect(figures).toHaveTextContent('500 in and 0 out');
    expect(figures).toHaveTextContent('Left out: Dollar account (USD).');
    expect(figures).toHaveTextContent('Not known for Chama');
    expect(figures).toHaveTextContent('1 loan not known');
  });

  it.each([
    [{ amount: 0, loans: 0, loansNotKnown: 2 }, 'Not known', '2 loans not known, as of now'],
    [{ amount: 0, loans: 0, loansNotKnown: 0 }, '—', 'No loans recorded as owing now'],
    [{ amount: 500, loans: 1, loansNotKnown: 1 }, 'KES 500', 'On 1 loan, 1 loan not known, as of now'],
  ])('shows what is owed without inventing a zero: %o', async (owed, value, note) => {
    api({ owed });
    await show();

    const [shown, noted] = within(screen.getByText('You owe').parentElement!).getAllByRole('definition');
    expect(shown).toHaveTextContent(new RegExp(`^${value}$`));
    expect(noted).toHaveTextContent(note);
  });

  it('adds what statements add up to on the button, in words too', async () => {
    api();
    const { user } = await show();

    const chart = () => screen.getByRole('img', { name: /^Bar chart, June to November/ });
    expect(chart()).toHaveAccessibleName(/Really came in: no statements, 113,500.*125,500\. Spent/);
    expect(chart()).not.toHaveAccessibleName(/add up to/);

    await user.click(screen.getByRole('button', { name: 'Show what statements add up to' }));

    expect(chart()).toHaveAccessibleName(/Statements add up to: .*254,500\./);
    expect(screen.getByText(/November also has 38,000 borrowed/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Hide what statements add up to' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('shows income, spending and loans, without inventing amounts', async () => {
    api();
    await show();

    const came = screen.getByRole('list', { name: 'Income by source' });
    expect(came).toHaveTextContent('94,000');
    const went = screen.getByRole('list', { name: 'Spending by category' });
    expect(went).toHaveTextContent('Bank 366 · M-Pesa 650');
    expect(screen.getByText(/43,000 is not here: it is the group’s money/)).toBeInTheDocument();

    const loans = screen.getByRole('region', { name: 'Loans and credit' });
    expect(loans).toHaveTextContent('27,300 owed of 30,000');
    expect(loans).toHaveTextContent('Next: 3,200 on 25 Dec. Paid out to M-Pesa on 12 Nov.');
    expect(within(loans).getByRole('img', { name: 'SHOFCO loan: 2,700 of 30,000 repaid' })).toBeInTheDocument();
    expect(loans).toHaveTextContent('Table bankingAmount owed not known');
    expect(loans).toHaveTextContent('Repaid on time 4 times in a row. Your limit went up from 8,000 to 10,000.');
    expect(loans).not.toHaveTextContent('Old loan app');
    expect(loans).toHaveTextContent('Borrowing cost you 1,300 in November: 1,300 on SHOFCO loan.');
    expect(loans).toHaveTextContent('The cost of 1 repayment is not known');
    expect(screen.getByRole('link', { name: 'All transactions' })).toHaveAttribute('href', '/finance/transactions');
  });

  it.each([
    ['interest', { borrowed: 10000, owed: 9000, interestRate: 10 }],
    ['a fee', { borrowed: 10000, owed: 9000, feeAmount: 500 }],
    ['charges', { borrowed: 10000, owed: 11000 }],
  ])('does not set owed against the amount borrowed when it may hold %s', async (_, amounts) => {
    api({}, { ...cards, loans: [{ ...loan, ...amounts, loanId: 'e', name: 'Sacco loan' }] });
    await show();

    const loans = screen.getByRole('region', { name: 'Loans and credit' });
    expect(loans).toHaveTextContent('owed');
    expect(loans).not.toHaveTextContent('owed of');
    expect(within(loans).queryByRole('img')).not.toBeInTheDocument();
  });

  it('says when there are no loans', async () => {
    api({}, { month: '2026-11', costInMonth: 0, costsNotKnown: 0, loans: [] });
    await show();

    expect(screen.getByRole('region', { name: 'Loans and credit' })).toHaveTextContent('No loans recorded.');
  });

  it('offers an upload when nothing is imported', async () => {
    api({ months: [], accounts: 0 });
    await show();

    expect(screen.getByRole('heading', { name: 'Nothing imported yet' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Upload a statement' })).toHaveAttribute('href', '/statements');
    expect(asked).toEqual([null]);
  });

  it('ignores a month in the address that is not one', async () => {
    api();
    await show('2026-13');

    expect(asked[0]).toBeNull();
  });

  it('fails when the figures cannot be read, for the error page', async () => {
    server.use(http.get(apiUrl('/finance/summary'), () => apiError(404, 'Not found')));

    await expect(FinanceOverview({ groupsLink: false })).rejects.toThrow();
  });
});
