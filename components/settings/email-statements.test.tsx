import { screen, waitFor, within } from '@testing-library/react';
import { http } from 'msw/http';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { EmailSender, GoogleStatus } from '@/lib/api/service/integration-service';
import { apiUrl } from '@/test/api';
import { apiError, apiOk } from '@/test/msw/responses';
import { server } from '@/test/msw/server';
import { renderWithProviders } from '@/test/render';
import { testSession } from '@/test/session';
import { EmailStatements } from './email-statements';

vi.mock('next/navigation', async (original) => ({
  ...(await original<typeof import('next/navigation')>()),
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));

const bank: EmailSender = {
  id: 's1',
  email: 'statements@bank.test',
  displayName: 'Your bank',
  documentType: 'BANK',
  credentialProfileId: 'k1',
  watched: true,
  needsPassword: false,
  lastDocumentAt: '2026-12-02T10:00:00',
};
const sacco: EmailSender = {
  id: 's2',
  email: 'statements@sacco.test',
  displayName: 'SHOFCO',
  watched: false,
  needsPassword: false,
};

function backend({
  status = { id: 'g1', status: 'ACTIVE', email: 'me@gmail.test' } as GoogleStatus,
  senders = [bank, sacco],
} = {}) {
  const sent: { path: string; body: unknown }[] = [];
  const record = async (request: Request) => {
    const text = await request.text();
    sent.push({
      path: `${request.method} ${new URL(request.url).pathname.replace('/api/v1', '')}`,
      body: text ? JSON.parse(text) : undefined,
    });
  };
  server.use(
    http.get(apiUrl('/google/status'), () => apiOk(status)),
    http.get(apiUrl('/google/senders'), () => apiOk(senders)),
    http.get(apiUrl('/vault'), () => apiOk({ content: [{ id: 'k1', label: 'Bank statements' }] })),
    http.post(apiUrl('/google/disconnect'), async ({ request }) => {
      await record(request);
      status = { status: 'DISCONNECTED' };
      return apiOk('ok');
    }),
    http.post(apiUrl('/vault'), async ({ request }) => {
      await record(request);
      return apiOk('k2');
    }),
    http.put(apiUrl('/google/senders/:id'), async ({ request }) => {
      await record(request);
      return apiOk({});
    }),
  );
  return sent;
}

const render = () => renderWithProviders(<EmailStatements />, { session: testSession() });

describe('EmailStatements', () => {
  beforeEach(() => vi.restoreAllMocks());

  it('shows the connection, the saved senders and "email me" as later', async () => {
    backend();
    render();

    expect(await screen.findByText('Gmail · me@gmail.test')).toBeInTheDocument();
    expect(screen.getByText('statements@bank.test')).toBeInTheDocument();
    expect(screen.getByText('Read 2 Dec')).toBeInTheDocument();
    expect(screen.getByText('Not watched')).toBeInTheDocument();
    expect(screen.getByText(/1 of 2 watched/)).toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: /Email me/ })).toBeDisabled();
    expect(screen.getByText('LATER')).toBeInTheDocument();
  });

  it('offers to connect when Gmail was never connected', async () => {
    backend({ status: { status: 'DISCONNECTED' }, senders: [] });
    server.use(http.get(apiUrl('/google/authorize'), () => apiOk('https://accounts.test/o')));
    const assign = vi.fn();
    vi.stubGlobal('location', { ...window.location, assign });
    const { user } = render();

    await user.click(await screen.findByRole('button', { name: 'Connect Gmail' }));

    await waitFor(() => expect(assign).toHaveBeenCalledWith('https://accounts.test/o'));
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    vi.unstubAllGlobals();
  });

  it('offers to reconnect, without scanning, when Gmail needs it', async () => {
    backend({ status: { id: 'g1', status: 'NEEDS_RECONNECT' } });
    render();

    expect(await screen.findByRole('button', { name: 'Reconnect Gmail' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Scan again' })).toBeDisabled();
  });

  it('disconnects and then shows the senders as kept', async () => {
    const sent = backend();
    const { user } = render();

    await user.click(await screen.findByRole('button', { name: 'Disconnect' }));

    expect(await screen.findByText('Gmail is disconnected')).toBeInTheDocument();
    expect(screen.getByText('Your bank')).toBeInTheDocument();
    expect(sent.map((call) => call.path)).toEqual(['POST /google/disconnect']);
  });

  it('scans and marks the new senders, with their PDF counts', async () => {
    const senders = [bank];
    backend({ senders });
    server.use(
      http.post(apiUrl('/google/senders/scan'), () => {
        senders.push(sacco);
        return apiOk([
          { ...bank, pdfCount: 11 },
          { ...sacco, pdfCount: 3 },
        ]);
      }),
    );
    const { user } = render();

    await user.click(await screen.findByRole('button', { name: 'Scan again' }));

    expect(await screen.findByText('Scanned your inbox. 1 new sender found.')).toBeInTheDocument();
    const row = screen.getByRole('row', { name: /SHOFCO/ });
    expect(within(row).getByText('NEW')).toBeInTheDocument();
    expect(within(row).getByText(/3 PDFs/)).toBeInTheDocument();
  });

  it('saves a watched sender with its type and a new password', async () => {
    const sent = backend();
    const { user } = render();

    await user.click(await screen.findByRole('checkbox', { name: 'Watch SHOFCO' }));
    expect(screen.getByText('Pick a type and password')).toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText('Type for SHOFCO'), 'SACCO');
    await user.selectOptions(screen.getByLabelText('Password for SHOFCO'), 'new');
    await user.type(screen.getByLabelText('New password for SHOFCO'), 'secret');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(await screen.findByText(/Saved\. 2 senders watched/)).toBeInTheDocument();
    expect(sent).toEqual([
      { path: 'POST /vault', body: { label: 'SHOFCO', plainPassword: 'secret' } },
      {
        path: 'PUT /google/senders/s2',
        body: { watched: true, documentType: 'SACCO', credentialProfileId: 'k2' },
      },
    ]);
  });

  it('does not send a watched sender that has no type or password', async () => {
    const sent = backend();
    const { user } = render();

    await user.click(await screen.findByRole('checkbox', { name: 'Watch SHOFCO' }));
    await user.click(screen.getByRole('checkbox', { name: 'Watch Your bank' }));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'SHOFCO is not watched yet: pick a type and password.',
    );
    expect(sent).toEqual([
      {
        path: 'PUT /google/senders/s1',
        body: { watched: false, documentType: 'BANK', credentialProfileId: 'k1' },
      },
    ]);
  });

  it('keeps the choices and claims nothing when saving fails', async () => {
    backend();
    server.use(http.put(apiUrl('/google/senders/:id'), () => apiError(404, 'Sender not found')));
    const { user } = render();

    await user.click(await screen.findByRole('checkbox', { name: 'Watch Your bank' }));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Your bank was not saved.');
    expect(screen.queryByText(/Saved\./)).not.toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: 'Watch Your bank' })).not.toBeChecked();
  });

  it('gives a new password a free label', async () => {
    const sent = backend({ senders: [{ ...sacco, displayName: 'Bank statements' }] });
    server.use(
      http.get(apiUrl('/vault'), () =>
        apiOk({
          content: [
            { id: 'k1', label: 'Bank statements' },
            { id: 'k3', label: 'Bank statements (2)' },
          ],
        }),
      ),
    );
    const { user } = render();

    await user.click(await screen.findByRole('checkbox', { name: 'Watch Bank statements' }));
    await user.selectOptions(screen.getByLabelText('Type for Bank statements'), 'SACCO');
    await waitFor(() =>
      expect(screen.getByLabelText('Password for Bank statements')).toBeEnabled(),
    );
    await user.selectOptions(screen.getByLabelText('Password for Bank statements'), 'new');
    await user.type(screen.getByLabelText('New password for Bank statements'), 'secret');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    await screen.findByText(/Saved\./);
    expect(sent[0].body).toEqual({ label: 'Bank statements (3)', plainPassword: 'secret' });
  });

  it('still unwatches a sender when another one fails to save', async () => {
    const other = { ...sacco, id: 's0', documentType: 'SACCO' as const };
    const sent = backend({ senders: [other, bank] });
    server.use(http.post(apiUrl('/vault'), () => apiError(400, 'Refused')));
    const { user } = render();

    await user.click(await screen.findByRole('checkbox', { name: 'Watch SHOFCO' }));
    await waitFor(() => expect(screen.getByLabelText('Password for SHOFCO')).toBeEnabled());
    await user.selectOptions(screen.getByLabelText('Password for SHOFCO'), 'new');
    await user.type(screen.getByLabelText('New password for SHOFCO'), 'secret');
    await user.click(screen.getByRole('checkbox', { name: 'Watch Your bank' }));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('SHOFCO was not saved.');
    expect(sent.map((call) => call.path)).toEqual(['PUT /google/senders/s1']);
    expect(screen.getByText(/Saved\. 0 senders watched/)).toBeInTheDocument();
  });

  it('counts a watched sender with no type and says when its change was not saved', async () => {
    const sent = backend({
      senders: [{ ...bank, documentType: undefined, credentialProfileId: undefined }],
    });
    const { user } = render();

    expect(await screen.findByText(/1 of 1 watched/)).toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: 'Watch Your bank' })).toBeChecked();
    expect(screen.getByText('Watched, choose a type')).toBeInTheDocument();
    await waitFor(() => expect(screen.getByLabelText('Password for Your bank')).toBeEnabled());
    await user.selectOptions(screen.getByLabelText('Password for Your bank'), 'k1');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Your change to Your bank was not saved: pick a type and password.',
    );
    expect(sent).toEqual([]);
  });

  it('offers a retry when the saved passwords cannot be loaded', async () => {
    backend();
    server.use(http.get(apiUrl('/vault'), () => apiError(403, 'No')));
    render();

    expect(await screen.findByRole('alert')).toHaveTextContent('load your saved passwords');
    expect(screen.getByLabelText('Password for Your bank')).toBeDisabled();
    expect(screen.getByLabelText('Password for Your bank')).toHaveValue('k1');
  });

  it('promises no next check while disconnected', async () => {
    backend({ status: { status: 'DISCONNECTED' }, senders: [bank] });
    const { user } = render();

    await user.selectOptions(await screen.findByLabelText('Type for Your bank'), 'SACCO');
    expect(screen.getByText('Starts once Gmail is connected')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(await screen.findByText(/Nothing is read until Gmail is connected/)).toBeInTheDocument();
  });

  it('locks the rows while saving', async () => {
    backend();
    let release = () => {};
    server.use(
      http.put(apiUrl('/google/senders/:id'), async () => {
        await new Promise<void>((resolve) => (release = resolve));
        return apiOk({});
      }),
    );
    const { user } = render();

    await user.click(await screen.findByRole('checkbox', { name: 'Watch Your bank' }));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() => expect(screen.getByLabelText('Type for SHOFCO')).toBeDisabled());
    expect(screen.getByRole('checkbox', { name: 'Watch Your bank' })).toBeDisabled();
    release();
    await screen.findByText(/Saved\./);
  });

  it('says so when the settings cannot be loaded', async () => {
    backend();
    server.use(http.get(apiUrl('/google/senders'), () => apiError(403, 'No')));
    render();

    expect(await screen.findByRole('alert')).toHaveTextContent('load your email settings');
  });
});
