import { configure, screen, within } from '@testing-library/react';
import { http } from 'msw/http';
import { describe, expect, it, vi } from 'vitest';
import { apiUrl } from '@/test/api';
import { apiError, apiOk } from '@/test/msw/responses';
import { server } from '@/test/msw/server';
import { renderWithProviders } from '@/test/render';
import { testSession } from '@/test/session';
import { FinanceGroups } from './finance-groups';

configure({ asyncUtilTimeout: 5000 });
vi.setConfig({ testTimeout: 20_000 });

const olals = {
  id: 'g1',
  name: 'The Olals group',
  role: 'TREASURER',
  paidTo: 'MY_MPESA',
  keptIn: { accountId: 'a2', name: 'Olals safekeeping' },
  contributions: [{ amount: 1000, members: 10, frequency: 'WEEKLY', style: 'POT', startDate: '2026-11-01' }],
  lends: false,
  hasDividends: false,
  members: [],
};

const figures = {
  groupId: 'g1',
  month: '2026-11',
  collected: {
    amount: 43000,
    expected: 45000,
    behindOn: '2026-11-30',
    behind: [{ memberId: 'm1', name: 'Peter K.', amount: 2000 }],
    unclear: [{ memberId: 'm1', name: 'Peter K.', amount: 700 }],
    contributions: [{ periods: [{ number: 1, startsOn: '2026-11-01', collected: 9000, expected: 9000, onStatements: true }] }],
  },
  sentToKeptIn: 43000,
  pot: { amount: 184000, source: 'ACCOUNT_BALANCE' },
  linesToReview: 2,
};

const render = () => renderWithProviders(<FinanceGroups />, { session: testSession() });
const groups = (list: unknown[]) => server.use(http.get(apiUrl('/groups'), () => apiOk(list)));

describe('FinanceGroups', () => {
  it('shows who is behind, what is not counted and the month on each card', async () => {
    groups([olals]);
    server.use(http.get(apiUrl('/groups/figures'), () => apiOk({ month: '2026-11', groups: [figures] })));
    render();

    const card = await screen.findByRole('article', { name: 'Group card' });
    expect(within(card).getByText('43,000 of 45,000')).toBeInTheDocument();
    expect(card).toHaveTextContent('Behind as of 30 Nov: Peter K. 2,000');
    expect(card).toHaveTextContent('Paid, but not counted as a contribution: Peter K. 700');
    expect(card).toHaveTextContent('184,000');
    expect(card).toHaveTextContent('2 payments are still to review');
  });

  const show = async (changed: object) => {
    groups([olals]);
    server.use(
      http.get(apiUrl('/groups/figures'), () => apiOk({ month: '2026-11', groups: [{ ...figures, ...changed }] })),
    );
    render();
    return screen.findByRole('article', { name: 'Group card' });
  };

  it('names those not known as members, and a loan whose amount is not known', async () => {
    const card = await show({
      collected: { ...figures.collected, unclear: [{ amount: 4000 }], membersNotNamed: 2 },
      loans: [{ id: 'l1', name: 'Group loan' }],
    });
    await within(card).findByText('43,000 of 45,000');
    expect(card).toHaveTextContent('Paid, but not counted as a contribution: People not known as members 4,000');
    expect(card).toHaveTextContent('2 members are not known by name');
    expect(card).toHaveTextContent('Group loanNot known');
  });

  const nothing = {
    collected: { amount: 0, expected: 0, behind: [], unclear: [], contributions: [], membersNotNamed: 0 },
    sentToKeptIn: 0,
    pot: undefined,
    linesToReview: 1,
  };

  it('does not show 0 of 0 when nothing is expected yet', async () => {
    const card = await show(nothing);
    await within(card).findByText('1 payment is still to review, so not in these figures.', { exact: false });
    expect(card).not.toHaveTextContent('0 of 0');
    expect(card).toHaveTextContent('Payments found on your statements will show here.');
  });

  it('does not say nothing was found when money arrived off statements', async () => {
    const periods = [{ number: 1, startsOn: '2026-11-01', collected: 500, expected: 9000, onStatements: false }];
    const card = await show({ ...nothing, collected: { ...nothing.collected, contributions: [{ periods }] } });
    await within(card).findByRole('img', { name: /Collected each week: 1 Nov 500/ });
    expect(card).not.toHaveTextContent('0 of 0');
    expect(card).not.toHaveTextContent('will show here');
  });

  it('keeps the cards when the figures cannot be loaded', async () => {
    groups([olals]);
    server.use(http.get(apiUrl('/groups/figures'), () => apiError(400, 'Bad month')));
    render();

    expect(await screen.findByRole('alert')).toHaveTextContent('The group figures could not be loaded.');
    expect(screen.getByRole('article', { name: 'Group card' })).toHaveTextContent('Payments found on your statements');
  });

  it('says when the groups cannot be loaded', async () => {
    groups([]);
    server.use(
      http.get(apiUrl('/groups'), () => apiError(403, 'No')),
      http.get(apiUrl('/groups/figures'), () => apiOk({ month: '2026-11', groups: [] })),
    );
    render();

    expect(await screen.findByRole('alert')).toHaveTextContent('Your groups could not be loaded.');
  });
});
