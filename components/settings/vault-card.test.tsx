import { screen, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw/http';
import { toast } from 'sonner';
import { describe, expect, it, vi } from 'vitest';
import { apiUrl } from '@/test/api';
import { apiOk } from '@/test/msw/responses';
import { server } from '@/test/msw/server';
import { renderWithProviders } from '@/test/render';
import { testSession } from '@/test/session';
import { VaultCard } from './vault-card';

describe('VaultCard', () => {
  it('shows only what the backend says about a key', async () => {
    server.use(
      http.get(apiUrl('/vault'), () =>
        apiOk({
          content: [
            {
              id: 'k1',
              label: 'Bank statements',
              senders: [{ senderEmail: 'statements@equity.test' }],
            },
          ],
        }),
      ),
    );
    renderWithProviders(<VaultCard />, { session: testSession() });

    expect(await screen.findByText('statements@equity.test')).toBeInTheDocument();
    expect(screen.getByText('Used to unlock 0 documents')).toBeInTheDocument();
    expect(screen.queryByText(/Added/)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Delete Bank statements' })).toBeInTheDocument();
  });

  /** One key whose name follows successful renames; `refusal` makes the rename fail instead. */
  function oneKey(refusal?: { status: number; message: string }) {
    let label = 'Old name';
    const sent: unknown[] = [];
    server.use(
      http.get(apiUrl('/vault'), () => apiOk({ content: [{ id: 'k1', label }] })),
      http.patch(apiUrl('/vault/k1'), async ({ request }) => {
        const body = (await request.json()) as { label: string };
        sent.push(body);
        if (refusal) return HttpResponse.json(refusal, { status: refusal.status });
        label = body.label;
        return apiOk({ id: 'k1', label });
      }),
    );
    return sent;
  }

  async function startRename() {
    const { user } = renderWithProviders(<VaultCard />, { session: testSession() });
    await user.click(await screen.findByRole('button', { name: 'Rename Old name' }));
    const box = screen.getByRole('textbox', { name: 'New name for Old name' });
    await user.clear(box);
    return { user, box };
  }

  it('renames a key', async () => {
    const sent = oneKey();
    const { user, box } = await startRename();
    expect(box).toHaveAttribute('maxlength', '255');
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();

    await user.type(box, ' Equity ');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    expect(await screen.findByRole('button', { name: 'Rename Equity' })).toBeInTheDocument();
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    expect(sent).toEqual([{ label: 'Equity' }]);
  });

  it.each([
    [400, "Credentials with the label 'Taken' already exist"],
    [404, 'Credential profile not found'],
  ])('keeps the box open and says why when the rename is refused (%i)', async (status, message) => {
    const error = vi.spyOn(toast, 'error');
    oneKey({ status, message });
    const { user, box } = await startRename();

    await user.type(box, 'Taken');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(error).toHaveBeenCalledWith(message));
    expect(box).toHaveValue('Taken');
    error.mockRestore();
  });

  it('cancels without sending anything', async () => {
    const sent = oneKey();
    const { user } = await startRename();

    await user.click(screen.getByRole('button', { name: 'Cancel' }));

    expect(screen.getByRole('button', { name: 'Rename Old name' })).toBeInTheDocument();
    expect(sent).toEqual([]);
  });
});
