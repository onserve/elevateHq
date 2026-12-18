import { screen, waitFor } from '@testing-library/react';
import { http } from 'msw/http';
import { describe, expect, it } from 'vitest';
import { FeaturesProvider } from '@/components/providers/features-provider';
import type { Transaction } from '@/lib/api/service/finance-service';
import type { Features } from '@/lib/features';
import { apiUrl } from '@/test/api';
import { projectHandlers } from '@/test/msw/handlers/projects';
import { recordRequests } from '@/test/msw/requests';
import { apiOk, requireAuth } from '@/test/msw/responses';
import { server } from '@/test/msw/server';
import { expectQueryNotFetched, renderWithProviders, waitForQueries } from '@/test/render';
import { testSession } from '@/test/session';
import { TransactionForm } from './transaction-form';

/** A transaction linked to a project. Its project name only shows once the options load. */
const linkedTransaction: Transaction = {
  id: '00000000-0000-4000-8000-000000000001',
  description: 'Cabinet doors',
  type: 'EXPENSE',
  category: 'Hardware',
  amount: 18_000,
  date: '2026-12-01',
  account: 'M-PESA',
  projectId: 'project-1',
  createdAt: '2026-12-01T09:00:00',
  updatedAt: '2026-12-01T09:00:00',
};

function renderForm(features: Features, transactionData?: Transaction) {
  if (features.projects) server.use(...projectHandlers);
  const requests = recordRequests();
  const view = renderWithProviders(
    <FeaturesProvider features={features}>
      <TransactionForm transactionData={transactionData} />
    </FeaturesProvider>,
    { session: testSession() },
  );
  return { requests, ...view };
}

describe('TransactionForm project picker', () => {
  it.each([
    ['both flags off', { projects: false, tasks: false }],
    ['only tasks on', { projects: false, tasks: true }],
  ])('is not there and loads no project options (%s)', async (_, features) => {
    const { requests, queryClient } = renderForm(features);

    expectQueryNotFetched(queryClient, ['projects', 'options']);
    // The goal picker still loads its options.
    await waitForQueries(queryClient, ['goals', 'options']);
    expect(requests).toEqual(['GET /goals/options']);
    expect(screen.getByText('Goal')).toBeInTheDocument();
    expect(screen.queryByText('Project')).not.toBeInTheDocument();
    expect(screen.queryByRole('combobox', { name: /project/i })).not.toBeInTheDocument();
  });

  it("keeps the transaction's existing project when it is saved with Projects parked", async () => {
    let sent: unknown;
    server.use(
      http.put(apiUrl('/finance/:id'), async ({ request }) => {
        const denied = requireAuth(request);
        if (denied) return denied;
        sent = await request.json();
        return apiOk({ ...linkedTransaction, ...(sent as object) });
      }),
    );
    const { user } = renderForm({ projects: false, tasks: false }, linkedTransaction);

    await user.click(screen.getByRole('button', { name: 'Save Changes' }));

    await waitFor(() =>
      expect(sent).toMatchObject({ description: 'Cabinet doors', projectId: 'project-1' }),
    );
  });

  it('shows the linked project from the loaded options with the projects flag on, as before', async () => {
    const { requests, queryClient } = renderForm({ projects: true, tasks: false }, linkedTransaction);

    const picker = screen.getByRole('combobox', { name: /project/i });
    await waitFor(() => expect(picker).toHaveTextContent('Kitchen renovation'));
    await waitForQueries(queryClient);
    expect([...requests].sort()).toEqual(['GET /goals/options', 'GET /projects/options']);
  });
});
