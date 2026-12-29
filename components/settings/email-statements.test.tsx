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
    http.get(apiUrl('/vault'), () =>
      apiOk({ content: [{ id: 'k1', label: 'Bank statements' }] }),
    ),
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

    expect(await screen.findByText(/Pick a type and password for 1 more sender/)).toBeInTheDocument();
    expect(sent).toEqual([
      {
        path: 'PUT /google/senders/s1',
        body: { watched: false, documentType: 'BANK', credentialProfileId: 'k1' },
      },
    ]);
  });

  it('keeps the choices and claims nothing when saving fails', async () => {
    backend();
    server.use(
      http.put(apiUrl('/google/senders/:id'), () => apiError(404, 'Sender not found')),
    );
    const { user } = render();

    await user.click(await screen.findByRole('checkbox', { name: 'Watch Your bank' }));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() => expect(screen.getByRole('button', { name: 'Save changes' })).toBeEnabled());
    expect(screen.queryByText(/Saved\./)).not.toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: 'Watch Your bank' })).not.toBeChecked();
  });

  it('says so when the settings cannot be loaded', async () => {
    backend();
    server.use(http.get(apiUrl('/google/senders'), () => apiError(403, 'No')));
    render();

    expect(await screen.findByRole('alert')).toHaveTextContent('load your email settings');
  });
});
