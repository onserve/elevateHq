import { screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { FeaturesProvider } from '@/components/providers/features-provider';
import type { Features } from '@/lib/features';
import { projectHandlers } from '@/test/msw/handlers/projects';
import { recordRequests } from '@/test/msw/requests';
import { server } from '@/test/msw/server';
import { renderWithProviders } from '@/test/render';
import { testSession } from '@/test/session';
import { TransactionForm } from './transaction-form';

function renderForm(features: Features) {
  if (features.projects) server.use(...projectHandlers);
  const requests = recordRequests();
  renderWithProviders(
    <FeaturesProvider features={features}>
      <TransactionForm />
    </FeaturesProvider>,
    { session: testSession() },
  );
  return requests;
}

describe('TransactionForm project picker', () => {
  it.each([
    ['both flags off', { projects: false, tasks: false }],
    ['only tasks on', { projects: false, tasks: true }],
  ])('is not there and loads no project options (%s)', async (_, features) => {
    const requests = renderForm(features);

    // The goal picker still loads its options.
    await waitFor(() => expect(requests).toEqual(['GET /goals/options']));
    expect(screen.getByText('Goal')).toBeInTheDocument();
    expect(screen.queryByText('Project')).not.toBeInTheDocument();
    expect(screen.queryByRole('combobox', { name: /project/i })).not.toBeInTheDocument();
  });

  it('is there and loads the project options with the projects flag on, as before', async () => {
    const requests = renderForm({ projects: true, tasks: false });

    expect(screen.getByRole('combobox', { name: /project/i })).toBeInTheDocument();
    await waitFor(() => expect([...requests].sort()).toEqual(['GET /goals/options', 'GET /projects/options']));
  });
});
