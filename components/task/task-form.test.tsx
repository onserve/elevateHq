import { screen, waitFor } from '@testing-library/react';
import { http } from 'msw/http';
import { describe, expect, it } from 'vitest';
import { FeaturesProvider } from '@/components/providers/features-provider';
import type { Features } from '@/lib/features';
import { apiUrl } from '@/test/api';
import { projectHandlers } from '@/test/msw/handlers/projects';
import { taskFixtures } from '@/test/msw/handlers/tasks';
import { recordRequests } from '@/test/msw/requests';
import { apiOk, requireAuth } from '@/test/msw/responses';
import { server } from '@/test/msw/server';
import { renderWithProviders } from '@/test/render';
import { testSession } from '@/test/session';
import { TaskForm } from './task-form';

/** The form is only reachable with the tasks flag on; the project picker follows the projects flag. */
function renderForm(features: Features, task = taskFixtures[0]) {
  if (features.projects) server.use(...projectHandlers);
  const requests = recordRequests();
  const view = renderWithProviders(
    <FeaturesProvider features={features}>
      <TaskForm taskData={task} />
    </FeaturesProvider>,
    { session: testSession() },
  );
  return { requests, ...view };
}

describe('TaskForm with only tasks on (Projects parked)', () => {
  it('has no project picker and does not load project options', async () => {
    const { requests } = renderForm({ projects: false, tasks: true });

    // The goal picker still loads its options.
    await waitFor(() => expect(requests).toContain('GET /goals/options'));
    expect(screen.getByText('Goal')).toBeInTheDocument();
    expect(screen.queryByText('Project')).not.toBeInTheDocument();
    expect(requests.filter((request) => request.startsWith('GET /projects'))).toEqual([]);
  });

  it("keeps the task's existing project when it is saved", async () => {
    let sent: unknown;
    server.use(
      http.put(apiUrl('/tasks/:id'), async ({ request }) => {
        const denied = requireAuth(request);
        if (denied) return denied;
        sent = await request.json();
        return apiOk({ ...taskFixtures[0], ...(sent as object) });
      }),
    );
    const { user } = renderForm({ projects: false, tasks: true });

    await user.click(screen.getByRole('button', { name: 'Save Changes' }));

    await waitFor(() => expect(sent).toMatchObject({ title: 'Pay the carpenter', projectId: 'project-1' }));
  });
});

describe('TaskForm with both flags on', () => {
  it('shows the project picker with the task\'s project, as before', async () => {
    const { requests } = renderForm({ projects: true, tasks: true });

    expect(screen.getByText('Project')).toBeInTheDocument();
    await waitFor(() => expect(requests).toContain('GET /projects/options'));
    expect(await screen.findByRole('combobox', { name: 'Project' })).toHaveTextContent('Kitchen renovation');
  });
});
