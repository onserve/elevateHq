import { screen, within } from '@testing-library/react';
import { http } from 'msw/http';
import { beforeEach, describe, expect, it } from 'vitest';
import type { MoneyMapData, MonthSummary } from '@/lib/api/service/overview-service';
import { apiUrl } from '@/test/api';
import { apiError, apiOk } from '@/test/msw/responses';
import { server } from '@/test/msw/server';
import { renderWithProviders } from '@/test/render';
import { setTestSession, testSession } from '@/test/session';
import { DashboardOverview } from './dashboard-overview';

const summary = {
  month: '2026-11',
  months: ['2026-11'],
  accounts: 7,
  otherDocuments: 5,
  earned: 125500,
  spent: 44061,
  saved: 18000,
  groupMoneyIn: 43000,
  leftOut: [],
} as unknown as MonthSummary;

const map: MoneyMapData = {
  month: '2026-11',
  moved: 48000,
  borrowed: 38000,
  yours: {
    total: 125500,
    from: [{ kind: 'INCOME', incomeSourceType: 'EMPLOYMENT', amount: 125500 }],
    to: [
      { kind: 'SPENT', amount: 44061 },
      { kind: 'STILL_IN_ACCOUNTS', amount: 81439 },
    ],
  },
  groupMoney: {
    total: 43000,
    from: [{ kind: 'GROUP_MEMBERS', name: 'Olals', amount: 43000 }],
    to: [{ kind: 'GROUP_TO_POT', name: 'Olals', keptIn: 'Bank', amount: 43000 }],
  },
};

const goal = { id: 'g1', title: 'Emergency fund', targetValue: 249000, completion: 19 };
const groups = [
  { id: 't', name: 'The Olals group', role: 'TREASURER', contributions: [{ amount: 1000, frequency: 'WEEKLY', style: 'POT' }] },
  {
    id: 'm',
    name: 'Odocks Chama',
    role: 'MEMBER',
    contributions: [
      { amount: 3500, frequency: 'QUARTERLY', style: 'ROTATING', members: 9, myTurn: 2, myTurnOn: '2027-02-01', fromTheOthers: 28000 },
    ],
  },
];
const figures = {
  month: '2026-11',
  groups: [
    {
      groupId: 't',
      collected: { amount: 43000, expected: 45000, behind: [{ name: 'Peter K.' }] },
      pot: { amount: 184000 },
    },
    { groupId: 'm', loans: [{ name: 'Table-banking loan', owed: 11000, dueOn: '2026-12-31' }] },
  ],
};

const since = '2026-12-01T08:00:00';
const needs = {
  total: 7,
  items: [
    {
      kind: 'QUESTION',
      since,
      question: { id: 'q1', prompt: 'Is M. Achieng in The Olals group?', statementId: 's1', lineId: 'l1' },
    },
    { kind: 'LOCKED_STATEMENT', since, lockedStatement: { statementId: 's2', filename: 'jan.pdf', senderHasKey: false } },
    {
      kind: 'LOCKED_STATEMENT',
      since,
      lockedStatement: { statementId: 's3', filename: 'feb.pdf', sender: { senderId: 'e0', name: 'KCB' } },
    },
    { kind: 'NEW_ACCOUNT', since, newAccount: { accountId: 'a1', displayName: 'Cashia ••2210', createdFrom: 'UPLOAD' } },
    { kind: 'SENDER_TO_WATCH', since, senderToWatch: { senderId: 'e1', name: 'SHOFCO', email: 'x@shofco.org' } },
  ],
};

function api(data: Partial<MonthSummary> = {}, content: object[] = [goal]) {
  server.use(
    http.get(apiUrl('/finance/summary'), () => apiOk({ ...summary, ...data })),
    http.get(apiUrl('/needs-you'), () => apiOk(needs)),
    http.get(apiUrl('/finance/map'), () => apiOk(map)),
    http.get(apiUrl('/goals'), () => apiOk({ content })),
    http.get(apiUrl('/goals/g1'), () => apiOk({ ...goal, currentValue: 48000, unit: 'KES' })),
    http.get(apiUrl('/groups'), () => apiOk(groups)),
    http.get(apiUrl('/groups/figures'), () => apiOk(figures)),
  );
}

/** The cards are async Server Components, which the client renderer can't run: resolve them first. */
async function resolve(node: unknown): Promise<unknown> {
  const { cloneElement, isValidElement } = await import('react');
  if (Array.isArray(node)) return Promise.all(node.map(resolve));
  if (!isValidElement<{ children?: unknown }>(node)) return node;
  if (typeof node.type === 'function' && node.type.constructor.name === 'AsyncFunction') {
    return resolve(await (node.type as (p: unknown) => Promise<unknown>)(node.props));
  }
  const { children } = node.props;
  if (children === undefined) return node;
  const next = await resolve(children);
  return Array.isArray(next)
    ? cloneElement(node, undefined, ...(next as React.ReactNode[]))
    : cloneElement(node, undefined, next as React.ReactNode);
}

async function show(groupsOn = true) {
  const ui = await resolve(await DashboardOverview({ userName: 'Amina Mwangi', groups: groupsOn }));
  renderWithProviders(ui as React.ReactElement);
}

const card = (name: string) => within(screen.getByRole('region', { name }));

describe('New Dashboard', () => {
  beforeEach(() => setTestSession(testSession()));

  it('shows the greeting, figures, money map, goals and groups', async () => {
    api();
    await show();

    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/Good \w+, Amina$/);
    expect(screen.getByText('Your November across 7 accounts and 5 other documents.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Upload a statement' })).toHaveAttribute('href', '/statements');
    expect(screen.getByRole('link', { name: 'Create a goal' })).toHaveAttribute('href', '/goals');
    expect(screen.getByText('KES 125,500')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: /Money map for November/ })).toHaveAccessibleName(
      /Still in your accounts 81,439.*Olals pot, in Bank 43,000/,
    );
    expect(screen.getByText(/48,000 you moved.*38,000 you borrowed/)).toBeInTheDocument();
    expect(card('Goals').getByRole('listitem')).toHaveTextContent('Emergency fund48,000 of 249,000');
    const [treasurer, member] = card('Your groups').getAllByRole('listitem');
    expect(treasurer).toHaveTextContent('Collected 43,000 of 45,000 in November · behind: Peter K. · pot 184,000');
    expect(member).toHaveTextContent('Your turn: February 2027, you receive 28,000 · Table-banking loan 11,000 due 31 Dec');
  });

  it('says so when nothing is imported, without asking for a map, and offers a first goal', async () => {
    api({ months: [], accounts: 0 }, []);
    server.use(http.get(apiUrl('/finance/map'), () => apiError(500, 'should not be asked')));
    await show(false);

    expect(screen.getByText(/Nothing imported yet/)).toBeInTheDocument();
    expect(screen.queryByRole('img', { name: /Money map/ })).not.toBeInTheDocument();
    expect(card('Goals').getByRole('link', { name: 'Create a goal' })).toBeInTheDocument();
    expect(screen.queryByText('Your groups')).not.toBeInTheDocument();
  });

  it('keeps the page when goals and groups fail', async () => {
    api();
    server.use(
      http.get(apiUrl('/goals'), () => apiError(400, 'bad')),
      http.get(apiUrl('/groups'), () => apiError(404, 'gone')),
    );
    await show();

    expect(screen.getByText(/Couldn’t load your goals/)).toBeInTheDocument();
    expect(screen.getByText(/Couldn’t load your groups/)).toBeInTheDocument();
  });

  it('shows the percentage when one goal cannot be read', async () => {
    api();
    server.use(http.get(apiUrl('/goals/g1'), () => apiError(404, 'not found')));
    await show();

    expect(card('Goals').getByRole('listitem')).toHaveTextContent('Emergency fund19%');
  });

  it('fails as a whole when the figures cannot be read', async () => {
    api();
    server.use(http.get(apiUrl('/finance/summary'), () => apiError(400, 'bad month')));
    await expect(show()).rejects.toThrow();
  });

  it('lists what needs the user, each row opening where it is dealt with', async () => {
    api();
    await show();

    const rows = card('Needs you').getAllByRole('link');
    expect(rows.map((row) => [row.textContent, row.getAttribute('href')])).toEqual([
      ['Is M. Achieng in The Olals group?', '/statements/s1?line=l1'],
      ['jan.pdf is locked', '/statements'],
      ['A locked statement arrived from KCB', '/statements'],
      ['We created Cashia ••2210 from your upload. Check its name', '/statements/accounts/a1?rename=1'],
      ['SHOFCO statements found in your inbox. Watch this sender?', '/settings/email'],
    ]);
    expect(card('Needs you').getByText('And 2 more.')).toBeInTheDocument();
  });

  it('says so when nothing needs the user', async () => {
    api();
    server.use(http.get(apiUrl('/needs-you'), () => apiOk({ total: 0, items: [] })));
    await show();

    expect(card('Needs you').getByText('Nothing needs you right now.')).toBeInTheDocument();
  });

  it('keeps the rest of the page when the list cannot be loaded', async () => {
    api();
    server.use(http.get(apiUrl('/needs-you'), () => apiError(400, 'Boom')));
    await show();

    expect(card('Needs you').getByText(/Couldn’t load this list/)).toBeInTheDocument();
    expect(card('Goals').getByText('Emergency fund')).toBeInTheDocument();
  });

  it('leaves the list out while the statement screens are off', async () => {
    api();
    await show(false);

    expect(screen.queryByRole('region', { name: 'Needs you' })).not.toBeInTheDocument();
  });
});
