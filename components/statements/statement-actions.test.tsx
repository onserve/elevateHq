import { configure, screen, waitFor, within } from '@testing-library/react';
import { HttpResponse } from 'msw';
import { http } from 'msw/http';
import { toast } from 'sonner';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Statement } from '@/lib/api/service/account-service';
import type { ResponseBody } from '@/lib/api/types';
import { apiUrl } from '@/test/api';
import { apiError, apiOk } from '@/test/msw/responses';
import { server } from '@/test/msw/server';
import { renderWithProviders } from '@/test/render';
import { testSession } from '@/test/session';
import { StatementsView } from './statements-view';

// Typing and a refetch can take more than the default second when the machine is busy.
configure({ asyncUtilTimeout: 5000 });
vi.setConfig({ testTimeout: 20_000 });

type Accounts = NonNullable<ResponseBody<'getAccounts'>['data']>;

const statement = (extra: Partial<Statement>): Statement => ({
  id: 's1',
  filename: 'oct.pdf',
  status: 'COMPLETED',
  sourceChannel: 'UPLOAD',
  periodStart: '2026-10-01',
  periodEnd: '2026-10-31',
  uploadedDate: new Date().toISOString(),
  ...extra,
});

const account = (extra = {}): Accounts => ({
  groups: [
    {
      type: 'FINTECH',
      accounts: [{ id: 'a1', displayName: 'Cashia', statements: [statement({})], ...extra }],
    },
  ],
});

/** Serves `accounts.current`, so a test can change what a refresh returns. */
function mock(accounts: { current: Accounts }, keys: object[] = []) {
  server.use(
    http.get(apiUrl('/accounts'), () => apiOk(accounts.current)),
    http.get(apiUrl('/documents'), () => apiOk({ content: [], totalElements: 0 })),
    http.get(apiUrl('/google/status'), () => apiOk({ status: 'CONNECTED' })),
    http.get(apiUrl('/vault'), () => apiOk({ content: keys })),
  );
}

const refusal = (code: string, message: string) => HttpResponse.json({ status: 400, code, message }, { status: 400 });

const show = () => renderWithProviders(<StatementsView />, { session: testSession() });

describe('Statements actions', () => {
  beforeEach(() => {
    vi.spyOn(toast, 'error').mockClear();
  });

  it('renames an account from the pencil and shows the new name', async () => {
    const accounts = { current: account() };
    mock(accounts);
    let body: unknown;
    server.use(
      http.patch(apiUrl('/accounts/a1'), async ({ request }) => {
        body = await request.json();
        accounts.current = account({ displayName: 'Cashia savings' });
        return apiOk({});
      }),
    );
    const { user } = show();

    await user.click(await screen.findByRole('button', { name: 'Rename Cashia' }));
    const input = screen.getByRole('textbox', { name: 'Account name' });
    await user.clear(input);
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
    await user.type(input, ' Cashia savings ');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    expect(await screen.findByRole('heading', { name: 'Cashia savings' })).toBeInTheDocument();
    expect(body).toEqual({ displayName: 'Cashia savings' });
  });

  it('opens the name from "Check the name" and keeps it open when saving fails', async () => {
    mock({ current: account({ createdFromDocumentId: 's1' }) });
    server.use(http.patch(apiUrl('/accounts/a1'), () => apiError(404, 'Account not found')));
    const { user } = show();

    await user.click(await screen.findByRole('link', { name: 'Check the name' }));
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Account not found');
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.getByRole('heading', { name: 'Cashia' })).toBeInTheDocument();
  });

  it('tries a failed month again, and says when that is refused', async () => {
    mock({ current: account({ statements: [statement({ status: 'FAILED' })] }) });
    let calls = 0;
    server.use(
      http.post(apiUrl('/documents/s1/reprocess'), () => {
        calls += 1;
        return apiError(400, 'Not in a state to reprocess');
      }),
    );
    const { user } = show();

    await user.click(await screen.findByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Not in a state to reprocess'));
    expect(calls).toBe(1);
  });

  it('deletes an unfiled failed statement only after confirming', async () => {
    const accounts = { current: { statementsWithoutAccount: [statement({ status: 'FAILED' })] } as Accounts };
    mock(accounts);
    let calls = 0;
    server.use(
      http.delete(apiUrl('/documents/s1'), () => {
        calls += 1;
        accounts.current = {};
        return apiOk(null);
      }),
    );
    const { user } = show();

    await user.click(await screen.findByRole('button', { name: 'Delete' }));
    const dialog = screen.getByRole('alertdialog', { name: 'Delete oct.pdf?' });
    expect(calls).toBe(0);
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    expect(await screen.findByText('No statements yet')).toBeInTheDocument();
    expect(calls).toBe(1);
  });

  it('says when a delete fails', async () => {
    mock({ current: account({ statements: [statement({ status: 'FAILED' })] }) });
    server.use(http.delete(apiUrl('/documents/s1'), () => apiError(404, 'Document not found')));
    const { user } = show();

    await user.click(await screen.findByRole('button', { name: 'Delete' }));
    await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Document not found'));
  });

  const locked = { statementsWithoutAccount: [statement({ status: 'NEEDS_PASSWORD' })] } as Accounts;

  it('unlocks once, without saving the password, after a wrong one', async () => {
    const accounts = { current: locked };
    mock(accounts);
    const bodies: unknown[] = [];
    server.use(
      http.post(apiUrl('/documents/s1/unlock'), async ({ request }) => {
        bodies.push(await request.json());
        if (bodies.length === 1) return refusal('PDF_PASSWORD_INCORRECT', 'bad');
        accounts.current = {};
        return apiOk({});
      }),
    );
    const { user } = show();

    await user.click(await screen.findByRole('button', { name: 'Unlock this once' }));
    await user.type(screen.getByLabelText('PDF password'), 'nope');
    await user.click(screen.getByRole('button', { name: 'Unlock' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Incorrect password');
    await user.click(screen.getByRole('button', { name: 'Unlock' }));

    expect(await screen.findByText('No statements yet')).toBeInTheDocument();
    expect(bodies[1]).toEqual({ password: 'nope', savePassword: false });
  });

  it('shows the NOT_FINANCIAL message and refreshes the list', async () => {
    const accounts = { current: locked };
    mock(accounts);
    server.use(
      http.post(apiUrl('/documents/s1/unlock'), () => {
        accounts.current = {};
        return refusal('NOT_FINANCIAL', 'This is not a financial document, so it was removed.');
      }),
    );
    const { user } = show();

    await user.click(await screen.findByRole('button', { name: 'Unlock this once' }));
    await user.type(screen.getByLabelText('PDF password'), 'pw');
    await user.click(screen.getByRole('button', { name: 'Unlock' }));

    expect(await screen.findByText('No statements yet')).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('This is not a financial document, so it was removed.');
  });

  it('tries a failed month again', async () => {
    const accounts = { current: account({ statements: [statement({ status: 'FAILED' })] }) };
    mock(accounts);
    server.use(
      http.post(apiUrl('/documents/s1/reprocess'), () => {
        accounts.current = account({ statements: [statement({ status: 'UPLOADED' })] });
        return apiOk({}, { status: 202 });
      }),
    );
    const { user } = show();

    await user.click(await screen.findByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument());
    expect(screen.getByRole('region', { name: 'Just uploaded' })).toBeInTheDocument();
    expect(toast.error).not.toHaveBeenCalled();
  });

  it('unlocks with a saved password', async () => {
    const accounts = { current: locked };
    mock(accounts, [{ id: 'k1', profileName: 'My ID' }]);
    let body: unknown;
    server.use(
      http.post(apiUrl('/documents/s1/unlock'), async ({ request }) => {
        body = await request.json();
        accounts.current = {};
        return apiOk({});
      }),
    );
    const { user } = show();

    await user.click(await screen.findByRole('button', { name: 'Unlock this once' }));
    await user.selectOptions(await screen.findByRole('combobox', { name: 'Saved password' }), 'k1');
    await user.click(screen.getByRole('button', { name: 'Unlock' }));

    expect(await screen.findByText('No statements yet')).toBeInTheDocument();
    expect(body).toEqual({ vaultProfileId: 'k1' });
  });

  it.each([
    [409, undefined, 'This document is not locked.'],
    [400, 'PDF_UNREADABLE', 'This file cannot be read.'],
  ])('shows why unlocking was refused (%i %s)', async (status, code, message) => {
    mock({ current: locked });
    server.use(
      http.post(apiUrl('/documents/s1/unlock'), () => HttpResponse.json({ status, code, message }, { status })),
    );
    const { user } = show();

    await user.click(await screen.findByRole('button', { name: 'Unlock this once' }));
    await user.type(screen.getByLabelText('PDF password'), 'pw');
    await user.click(screen.getByRole('button', { name: 'Unlock' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(message);
  });

  it('uses its own words when the backend cannot be reached', async () => {
    mock({ current: account({ statements: [statement({ status: 'FAILED' })] }) });
    server.use(http.delete(apiUrl('/documents/s1'), () => HttpResponse.error()));
    const { user } = show();

    await user.click(await screen.findByRole('button', { name: 'Delete' }));
    await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('The file could not be deleted.'));
    expect(toast.error).toHaveBeenCalledTimes(1);
  });

  it('can delete a locked statement', async () => {
    const accounts = { current: locked };
    mock(accounts);
    server.use(
      http.delete(apiUrl('/documents/s1'), () => {
        accounts.current = {};
        return apiOk(null);
      }),
    );
    const { user } = show();

    await user.click(await screen.findByRole('button', { name: 'Delete' }));
    await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Delete' }));
    expect(await screen.findByText('No statements yet')).toBeInTheDocument();
  });

  it('flags an unfiled statement, without claiming the balances are wrong', async () => {
    mock({
      current: {
        statementsWithoutAccount: [
          statement({
            readingCheckStatus: 'NEEDS_CHECK',
            readingCheck: [
              { check: 'balance', detail: 'No opening balance to check against' },
              { check: 'dates', ok: true, detail: 'Dates are fine' },
            ],
          }),
        ],
      },
    });
    show();

    expect(await screen.findByText('Needs check')).toBeInTheDocument();
    expect(screen.getByText('No opening balance to check against')).toBeInTheDocument();
  });

  it('gives a loan with nothing to report a neutral reason', async () => {
    mock({
      current: {
        groups: [
          {
            type: 'LOAN',
            accounts: [
              {
                id: 'l1',
                displayName: 'Loan',
                statements: [statement({ readingCheckStatus: 'NEEDS_CHECK', readingCheck: [{ check: 'balance' }] })],
              },
            ],
          },
        ],
      },
    });
    show();

    expect(await screen.findByText('Needs check')).toBeInTheDocument();
    expect(screen.getByText(/This statement could not be fully checked/)).toBeInTheDocument();
    expect(screen.queryByText(/add up/)).not.toBeInTheDocument();
  });

  it('acts on failed and locked Other documents, and leaves an emptied last page', async () => {
    mock({ current: {} });
    let rows = [
      ...Array.from({ length: 10 }, (_, i) => ({ id: `d${i}`, filename: `doc${i}.pdf`, status: 'COMPLETED' })),
      { id: 'bad', filename: 'bad.pdf', status: 'FAILED' },
    ];
    server.use(
      http.get(apiUrl('/documents'), ({ request }) => {
        const number = Number(new URL(request.url).searchParams.get('page'));
        return apiOk({
          content: rows.slice(number * 10, number * 10 + 10),
          totalElements: rows.length,
          totalPages: Math.ceil(rows.length / 10),
          number,
          size: 10,
          first: number === 0,
          last: number === Math.ceil(rows.length / 10) - 1,
        });
      }),
      http.delete(apiUrl('/documents/bad'), () => {
        rows = rows.slice(0, 10);
        return apiOk(null);
      }),
    );
    const { user } = show();

    await user.click(await screen.findByRole('button', { name: /next/i }));
    const row = await screen.findByRole('row', { name: /bad\.pdf/ });
    expect(within(row).getByRole('button', { name: 'Try again' })).toBeInTheDocument();
    await user.click(within(row).getByRole('button', { name: 'Delete' }));
    await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Delete' }));

    expect(await screen.findByRole('row', { name: /doc0\.pdf/ })).toBeInTheDocument();
  });

  it('offers to unlock or delete a locked Other document', async () => {
    mock({ current: {} });
    server.use(
      http.get(apiUrl('/documents'), () =>
        apiOk({ content: [{ id: 'o', filename: 'bill.pdf', status: 'NEEDS_PASSWORD' }], totalElements: 1 }),
      ),
    );
    show();

    const row = await screen.findByRole('row', { name: /bill\.pdf/ });
    expect(within(row).getByRole('button', { name: 'Unlock this once' })).toBeInTheDocument();
    expect(within(row).getByRole('button', { name: 'Delete' })).toBeInTheDocument();
  });
});

describe('Deleting a statement', () => {
  it.each([
    [0, 'The file is removed for good.'],
    [1, 'The file is removed for good, and so is the 1 transaction imported from it into Finance. This cannot be undone.'],
    [12, 'The file is removed for good, and so are the 12 transactions imported from it into Finance. This cannot be undone.'],
  ])('warns about the imported lines (%i)', async (importedTransactions, warning) => {
    mock({ current: account({ statements: [statement({ status: 'FAILED', importedTransactions, failureReason: 'NO_TEXT' })] }) });
    const { user } = show();

    expect(await screen.findByText('(no text could be read from it)')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Delete' }));

    expect(screen.getByRole('alertdialog')).toHaveTextContent(warning);
  });
});

describe('A file that is not under an account', () => {
  it.each([
    ['NO_TEXT', 'no text could be read from it'],
    ['FILE_MISSING', 'the file is missing'],
  ] as const)('says why it was not read (%s)', async (failureReason, words) => {
    mock({ current: { groups: [], statementsWithoutAccount: [statement({ status: 'FAILED', failureReason })] } });
    show();

    const section = await screen.findByRole('region', { name: 'Not filed under an account' });
    expect(within(section).getByText(words)).toBeInTheDocument();
  });
});
