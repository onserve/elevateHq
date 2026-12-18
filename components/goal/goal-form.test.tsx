import { screen, waitFor } from '@testing-library/react';
import { http } from 'msw/http';
import { describe, expect, it } from 'vitest';
import { FeaturesProvider } from '@/components/providers/features-provider';
import type { Features } from '@/lib/features';
import { apiUrl } from '@/test/api';
import { goalFixtures } from '@/test/msw/handlers/goals';
import { projectHandlers } from '@/test/msw/handlers/projects';
import { recordRequests } from '@/test/msw/requests';
import { apiOk, requireAuth } from '@/test/msw/responses';
import { server } from '@/test/msw/server';
import { expectQueryNotFetched, renderWithProviders, waitForQueries } from '@/test/render';
import { testSession } from '@/test/session';
import { GoalForm } from './goal-form';

// The goal's projectName differs from the option's name on purpose: the picker shows the
// option's name only once the project options have loaded (until then, the goal's own name).
const linkedGoal = { ...goalFixtures[0], projectId: 'project-1', projectName: 'Name saved on the goal' };

function renderForm(features: Features) {
  if (features.projects) server.use(...projectHandlers);
  const requests = recordRequests();
  const view = renderWithProviders(
    <FeaturesProvider features={features}>
      <GoalForm goalData={linkedGoal} />
    </FeaturesProvider>,
    { session: testSession() },
  );
  return { requests, ...view };
}

describe('GoalForm project picker', () => {
  it.each([
    ['both flags off', { projects: false, tasks: false }],
    ['only tasks on', { projects: false, tasks: true }],
  ])('is not there and loads no project options (%s)', (_, features) => {
    const { requests, queryClient } = renderForm(features);

    expect(screen.getByText('Goal Title')).toBeInTheDocument();
    expect(screen.queryByText('Link to Project')).not.toBeInTheDocument();
    expect(screen.queryByText(/project/i)).not.toBeInTheDocument();
    expectQueryNotFetched(queryClient, ['projects', 'options']);
    expect(requests).toEqual([]);
  });

  it("keeps the goal's existing project when it is saved with Projects parked", async () => {
    let sent: unknown;
    server.use(
      http.put(apiUrl('/goals/:id'), async ({ request }) => {
        const denied = requireAuth(request);
        if (denied) return denied;
        sent = await request.json();
        return apiOk({ ...linkedGoal, ...(sent as object) });
      }),
    );
    const { user } = renderForm({ projects: false, tasks: true });

    await user.click(screen.getByRole('button', { name: 'Update Goal' }));

    await waitFor(() => expect(sent).toMatchObject({ title: 'Emergency fund', projectId: 'project-1' }));
  });

  it('shows the linked project from the loaded options with the projects flag on, as before', async () => {
    const { requests, queryClient } = renderForm({ projects: true, tasks: false });

    const picker = await screen.findByRole('combobox', { name: 'Link to Project' });
    await waitFor(() => expect(picker).toHaveTextContent('Kitchen renovation'));
    await waitForQueries(queryClient, ['projects', 'options']);
    expect(requests).toEqual(['GET /projects/options']);
  });
});
