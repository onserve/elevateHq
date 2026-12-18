import { screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { FeaturesProvider } from '@/components/providers/features-provider';
import type { Features } from '@/lib/features';
import { goalFixtures } from '@/test/msw/handlers/goals';
import { projectHandlers } from '@/test/msw/handlers/projects';
import { recordRequests } from '@/test/msw/requests';
import { server } from '@/test/msw/server';
import { renderWithProviders } from '@/test/render';
import { testSession } from '@/test/session';
import { GoalForm } from './goal-form';

const linkedGoal = { ...goalFixtures[0], projectId: 'project-1', projectName: 'Kitchen renovation' };

function renderForm(features: Features) {
  if (features.projects) server.use(...projectHandlers);
  const requests = recordRequests();
  renderWithProviders(
    <FeaturesProvider features={features}>
      <GoalForm goalData={linkedGoal} />
    </FeaturesProvider>,
    { session: testSession() },
  );
  return requests;
}

describe('GoalForm project picker', () => {
  it.each([
    ['both flags off', { projects: false, tasks: false }],
    ['only tasks on', { projects: false, tasks: true }],
  ])('is not there and loads no project options (%s)', async (_, features) => {
    const requests = renderForm(features);

    expect(screen.getByText('Goal Title')).toBeInTheDocument();
    expect(screen.queryByText('Link to Project')).not.toBeInTheDocument();
    expect(screen.queryByText(/project/i)).not.toBeInTheDocument();
    // Give a query that wrongly started the time to send its request.
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(requests).toEqual([]);
  });

  it('shows the linked project with the projects flag on, as before', async () => {
    const requests = renderForm({ projects: true, tasks: false });

    expect(await screen.findByRole('combobox', { name: 'Link to Project' })).toHaveTextContent('Kitchen renovation');
    await waitFor(() => expect(requests).toEqual(['GET /projects/options']));
  });
});
