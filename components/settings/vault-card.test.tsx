import { screen } from '@testing-library/react';
import { http } from 'msw/http';
import { describe, expect, it } from 'vitest';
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
});
