import { configure, screen, waitFor } from '@testing-library/react';
import { http } from 'msw/http';
import { describe, expect, it, vi } from 'vitest';
import { apiUrl } from '@/test/api';
import { apiError, apiOk } from '@/test/msw/responses';
import { server } from '@/test/msw/server';
import { renderWithProviders } from '@/test/render';
import { testSession } from '@/test/session';
import { FeaturesProvider } from '@/components/providers/features-provider';
import { FoundAcross } from './found-across';

configure({ asyncUtilTimeout: 5000 });
vi.setConfig({ testTimeout: 20_000 });

const render = () => renderWithProviders(<FoundAcross accountId="a1" />, { session: testSession() });
const findings = (answer: () => Response) => server.use(http.get(apiUrl('/accounts/a1/findings'), answer));

describe('FoundAcross', () => {
  it('words the charges, own money and repeating payments', async () => {
    findings(() =>
      apiOk({
        currency: 'KES',
        since: '2026-09-01',
        charges: { amount: 3695, by: [{ what: 'PAY_BILL', amount: 100 }, { what: 'SENDING', amount: 3000 }] },
        fromOwnAccounts: { amount: 144000, transfers: 3, accounts: [{ name: 'Sare', numberLast4: '3390' }] },
        repeating: [{ to: 'Kilimani Heights', category: 'Rent', when: 'SAME_DAY', dayOfMonth: 1 }],
        linesToReview: 1,
      }),
    );
    render();

    expect(await screen.findByText('KES 3,695 in charges since September')).toBeInTheDocument();
    expect(screen.getByText('Most of it on sends to people and pay bills.')).toBeInTheDocument();
    expect(screen.getByText('From Sare ••3390. Matched on both statements and counted once.')).toBeInTheDocument();
    expect(screen.getByText('Rent to Kilimani Heights on the 1st.')).toBeInTheDocument();
    expect(screen.getByText('1 line is still to review, so not counted here.')).toBeInTheDocument();
  });

  it('says when the account is not found or not the user’s', async () => {
    findings(() => apiError(404, 'Account not found'));
    render();
    expect(await screen.findByRole('alert')).toHaveTextContent('These findings could not be loaded.');
  });

  it('offers to compare charges with another account when the overview flag is on', async () => {
    findings(() => apiOk({ charges: { amount: 10 }, repeating: [] }));
    server.use(
      http.get(apiUrl('/accounts'), () =>
        apiOk({
          groups: [
            { type: 'BANK', accounts: [{ id: 'a1', displayName: 'Salary' }] },
            { type: 'FINTECH', accounts: [{ id: 'a2', displayName: 'Sare' }] },
          ],
        }),
      ),
    );
    renderWithProviders(
      <FeaturesProvider features={{ projects: false, tasks: false, overview: true }}>
        <FoundAcross accountId="a1" />
      </FeaturesProvider>,
      { session: testSession() },
    );
    expect(await screen.findByRole('link', { name: 'Compare charges with Sare' })).toHaveAttribute(
      'href',
      '/statements?compare=a1,a2',
    );
  });

  it('shows nothing when nothing was found', async () => {
    let asked = false;
    findings(() => {
      asked = true;
      return apiOk({ repeating: [] });
    });
    const { container } = render();
    await waitFor(() => expect(asked).toBe(true));
    await waitFor(() => expect(container).not.toHaveTextContent('Found across'));
  });
});
