import { configure, screen } from '@testing-library/react';
import { http } from 'msw/http';
import { describe, expect, it, vi } from 'vitest';
import { apiUrl } from '@/test/api';
import { apiError, apiOk } from '@/test/msw/responses';
import { server } from '@/test/msw/server';
import { renderWithProviders } from '@/test/render';
import { testSession } from '@/test/session';
import { LineLinks } from './line-links';

configure({ asyncUtilTimeout: 5000 });
vi.setConfig({ testTimeout: 20_000 });

const line = { id: 'l1', date: '2026-11-25', description: 'Pay bill: SHOFCO', direction: 'DEBIT' as const, amount: 3200 };
const render = (extra: object) =>
  renderWithProviders(<LineLinks line={{ ...line, ...extra }} accountName="M-Pesa ••7712" />, { session: testSession() });
const loanLine = { partOf: { type: 'LOAN', id: 'n1', name: 'SHOFCO loan' } };

describe('LineLinks', () => {
  it('shows both statements and the loan’s steps', async () => {
    server.use(
      http.get(apiUrl('/loans/n1'), () =>
        apiOk({
          owed: 27300,
          status: 'ACTIVE',
          payments: [{ lineId: 'p', date: '2026-11-25', type: 'REPAYMENT', amount: 3200, cost: 500, counted: true }],
        }),
      ),
    );
    render({
      ...loanLine,
      sameMoney: {
        note: 'Matched automatically.',
        matchedWith: { accountName: 'SHOFCO ••1205', date: '2026-11-25', description: 'Repayment received', direction: 'DEBIT', amount: 3200 },
      },
    });

    expect(screen.getByRole('region', { name: 'Same money, two statements' })).toHaveTextContent('SHOFCO ••1205 statement · 25 Nov');
    expect(await screen.findByRole('region', { name: 'This loan' })).toHaveTextContent('Still owed27,300');
  });

  it('says when the loan is not found', async () => {
    server.use(http.get(apiUrl('/loans/n1'), () => apiError(404, 'Loan not found')));
    render(loanLine);
    expect(await screen.findByRole('alert')).toHaveTextContent('This loan could not be loaded.');
  });

  it('shows the group’s figures for the line’s month', async () => {
    server.use(
      http.get(apiUrl('/groups/g1'), () => apiOk({ name: 'Odocks Chama', role: 'MEMBER' })),
      http.get(apiUrl('/groups/g1/figures'), () => apiOk({ month: '2026-11', putIn: 6000 })),
    );
    render({ partOf: { type: 'GROUP', id: 'g1', name: 'Odocks Chama' } });
    expect(await screen.findByRole('region', { name: 'Odocks Chama in November' })).toHaveTextContent('6,000');
  });
});
