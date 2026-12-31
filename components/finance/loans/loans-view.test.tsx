import { configure, screen, waitFor, within } from '@testing-library/react';
import { HttpResponse } from 'msw';
import { http } from 'msw/http';
import { toast } from 'sonner';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Loan } from '@/lib/api/service/loan-service';
import { apiUrl } from '@/test/api';
import { apiError, apiOk } from '@/test/msw/responses';
import { server } from '@/test/msw/server';
import { renderWithProviders } from '@/test/render';
import { testSession } from '@/test/session';
import { FinanceLoans } from './finance-loans';
import { blankLoan, owedText, toRequest } from './loan-model';
import { LoansView } from './loans-view';

vi.mock('sonner', () => ({ toast: { error: vi.fn() } }));
configure({ asyncUtilTimeout: 5000 });
vi.setConfig({ testTimeout: 20_000 });

const loan: Loan = {
  id: 'l1',
  name: 'SHOFCO loan',
  lenderType: 'SACCO',
  principal: 30000,
  owed: 27300,
  borrowed: 30000,
  repaid: 2700,
  cost: 0,
  dueOn: '2027-03-01',
  status: 'ACTIVE',
  paidOffByUser: false,
  payments: [],
  importedLines: 2,
  importedLinesToChange: 0,
};

function mock(loans: Loan[]) {
  server.use(
    http.get(apiUrl('/loans'), () => apiOk(loans)),
    http.get(apiUrl('/accounts'), () => apiOk({ groups: [] })),
    http.get(apiUrl('/groups'), () => apiOk([{ id: 'g1', name: 'Odocks Chama' }])),
  );
}

const show = () => renderWithProviders(<LoansView />, { session: testSession() });
const field = (label: string) => screen.findByRole('textbox', { name: label });

beforeEach(() => vi.mocked(toast.error).mockClear());

describe('toRequest', () => {
  it('says what the backend would refuse', () => {
    const result = toRequest({
      ...blankLoan(),
      lenderType: 'GROUP',
      principal: '0',
      interestRate: '101',
      instalments: '1.5',
      disbursedOn: '2026-12-02',
      dueOn: '2026-12-01',
    });
    expect('errors' in result && result.errors).toHaveLength(6);
  });

  it('leaves out what is not known', () => {
    const result = toRequest({ ...blankLoan(), name: ' Fuliza ', principal: '1,500', groupId: 'g1' });
    expect(result).toEqual({ body: { name: 'Fuliza', lenderType: 'LOAN_APP', principal: 1500, paidOff: false } });
  });

  it('refuses a comma in the interest', () => {
    const result = toRequest({ ...blankLoan(), name: 'Fuliza', interestRate: '7,5' });
    expect(result).toEqual({ errors: ['Write interest with a point, not a comma: 7.5.'] });
  });
});

describe('owedText', () => {
  it('sets owed against what was borrowed only when nothing else may be inside it', () => {
    expect(owedText(loan)).toBe('27,300 owed of 30,000');
    expect(owedText({ ...loan, owed: 33000, interestRate: 10 })).toBe('33,000 owed');
    expect(owedText({ ...loan, feeAmount: 500 })).toBe('27,300 owed');
    expect(owedText({ ...loan, owed: 33000 })).toBe('33,000 owed');
  });
});

describe('LoansView', () => {
  it('describes a loan from a group, then offers to change imported lines', async () => {
    const loans: Loan[] = [];
    mock(loans);
    let sent: unknown;
    let applied: unknown;
    server.use(
      http.post(apiUrl('/loans'), async ({ request }) => {
        sent = await request.json();
        const made = { ...loan, lenderType: 'GROUP' as const, name: 'Table loan', importedLinesToChange: 3 };
        loans.push(made);
        return apiOk({ loan: made, linesLabelled: 0 });
      }),
      http.post(apiUrl('/loans/l1/apply'), async ({ request }) => {
        applied = await request.json();
        return apiOk({ loan, linesLabelled: 3 });
      }),
    );
    const { user } = show();

    await user.type(await field('Name'), 'Table loan');
    await user.click(screen.getByRole('button', { name: 'One of my groups' }));
    await screen.findByRole('option', { name: 'Odocks Chama' });
    await user.selectOptions(screen.getByRole('combobox', { name: 'Group' }), 'g1');
    await user.type(await field('Amount borrowed (KES)'), '10,000');
    await user.click(screen.getByRole('button', { name: 'Save loan' }));

    const dialog = await screen.findByRole('alertdialog');
    expect(sent).toEqual({ name: 'Table loan', lenderType: 'GROUP', groupId: 'g1', principal: 10000, paidOff: false });
    expect(dialog).toHaveTextContent('3 imported lines');
    await user.click(within(dialog).getByRole('button', { name: 'Change them' }));
    await waitFor(() => expect(applied).toEqual({ importedLines: 3 }));
    expect(screen.getByRole('region', { name: 'Your loans' })).toHaveTextContent('Table loan');
  });

  it('keeps what was typed and says why the loan was refused', async () => {
    mock([]);
    server.use(http.post(apiUrl('/loans'), () => apiError(404, 'Group not found')));
    const { user } = show();

    await user.type(await field('Name'), 'Fuliza');
    await user.click(screen.getByRole('button', { name: 'Save loan' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Group not found');
    expect(await field('Name')).toHaveValue('Fuliza');
  });

  it('edits a loan and deletes it with its imported lines', async () => {
    mock([loan]);
    let sent: unknown;
    let deleted = '';
    server.use(
      http.put(apiUrl('/loans/l1'), async ({ request }) => {
        sent = await request.json();
        return apiOk({ loan, linesLabelled: 0 });
      }),
      http.delete(apiUrl('/loans/l1'), ({ request }) => {
        deleted = new URL(request.url).search;
        return new HttpResponse(null, { status: 204 });
      }),
    );
    const { user } = show();

    await user.click(await screen.findByRole('button', { name: /27,300 owed of 30,000/ }));
    expect(await field('Name')).toHaveValue('SHOFCO loan');
    await user.click(screen.getByRole('checkbox', { name: 'This loan is paid off' }));
    await user.click(screen.getByRole('button', { name: 'Save loan' }));
    await waitFor(() =>
      expect(sent).toEqual({
        name: 'SHOFCO loan',
        lenderType: 'SACCO',
        principal: 30000,
        dueOn: '2027-03-01',
        paidOff: true,
      }),
    );

    await waitFor(() => expect(screen.getByRole('button', { name: 'Delete loan' })).toBeEnabled());
    await user.click(screen.getByRole('button', { name: 'Delete loan' }));
    await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(deleted).toBe('?importedLines=2'));
  });

  it('says when the loans could not be loaded', async () => {
    mock([]);
    server.use(http.get(apiUrl('/loans'), () => apiError(500, 'Broken')));
    show();
    expect(await screen.findByRole('alert', {}, { timeout: 15_000 })).toHaveTextContent('could not be loaded');
  });
});

describe('FinanceLoans', () => {
  it('shows the described loans with a way to add one', async () => {
    mock([loan]);
    renderWithProviders(<FinanceLoans />, { session: testSession() });

    expect(await screen.findByText('27,300 owed of 30,000')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Describe a loan' })).toHaveAttribute('href', '/finance/loans');
  });
});
