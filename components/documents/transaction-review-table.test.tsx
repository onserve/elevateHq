import { screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { FeaturesProvider } from '@/components/providers/features-provider';
import type { ExtractedTransaction } from '@/lib/api/service/document-service';
import type { Features } from '@/lib/features';
import { projectHandlers } from '@/test/msw/handlers/projects';
import { recordRequests } from '@/test/msw/requests';
import { server } from '@/test/msw/server';
import { expectQueryNotFetched, renderWithProviders, waitForQueries } from '@/test/render';
import { testSession } from '@/test/session';
import { TransactionReviewTable } from './transaction-review-table';

const imported: ExtractedTransaction = {
  id: 'txn-1',
  txnDate: '2026-12-01',
  amount: 4_500,
  direction: 'DEBIT',
  description: 'Hardware store',
  selectedForFinance: 'SELECTED',
  parsingStatus: 'PARSED',
  createdAt: '2026-12-02T09:00:00',
  category: 'Hardware',
  projectId: 'project-1',
  goalId: 'goal-1',
};

/** The "Selected" tab: rows show the names of their project and goal. */
function renderTable(features: Features) {
  if (features.projects) server.use(...projectHandlers);
  const requests = recordRequests();
  const view = renderWithProviders(
    <FeaturesProvider features={features}>
      <TransactionReviewTable transactions={[imported]} onSubmit={vi.fn()} isViewOnly />
    </FeaturesProvider>,
    { session: testSession() },
  );
  return { requests, ...view };
}

describe('TransactionReviewTable project column', () => {
  it.each([
    ['both flags off', { projects: false, tasks: false }],
    ['only tasks on', { projects: false, tasks: true }],
  ])('is not there and loads no project options (%s)', async (_, features) => {
    const { requests, queryClient } = renderTable(features);

    expectQueryNotFetched(queryClient, ['projects', 'options']);
    // The goal column still loads its options.
    await waitForQueries(queryClient, ['goals', 'options']);
    expect(await screen.findByText('Emergency fund')).toBeInTheDocument();
    expect(requests).toEqual(['GET /goals/options']);
    expect(screen.getByRole('columnheader', { name: 'GOAL' })).toBeInTheDocument();
    expect(screen.queryByRole('columnheader', { name: 'PROJECT' })).not.toBeInTheDocument();
  });

  it('is there with the project name, from the loaded options, with the projects flag on', async () => {
    const { requests, queryClient } = renderTable({ projects: true, tasks: false });

    expect(screen.getByRole('columnheader', { name: 'PROJECT' })).toBeInTheDocument();
    // The name only shows once the options are loaded (the row holds the id).
    expect(await screen.findByText('Kitchen renovation')).toBeInTheDocument();
    await waitForQueries(queryClient);
    expect([...requests].sort()).toEqual(['GET /goals/options', 'GET /projects/options']);
  });
});
