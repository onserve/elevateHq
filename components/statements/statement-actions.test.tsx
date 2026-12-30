import { screen, waitFor, within } from '@testing-library/react';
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
function mock(accounts: { current: Accounts }) {
  server.use(
    http.get(apiUrl('/accounts'), () => apiOk(accounts.current)),
    http.get(apiUrl('/documents'), () => apiOk({ content: [], totalElements: 0 })),
    http.get(apiUrl('/google/status'), () => apiOk({ status: 'CONNECTED' })),
    http.get(apiUrl('/vault'), () => apiOk([])),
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
});
