import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { FeaturesProvider } from '@/components/providers/features-provider';
import type { Features } from '@/lib/features';
import { featuresHandler } from '@/test/msw/handlers/features';
import { taskHandlers } from '@/test/msw/handlers/tasks';
import { recordRequests } from '@/test/msw/requests';
import { server } from '@/test/msw/server';
import { accessFallbackStatus } from '@/test/not-found';
import { renderWithProviders, waitForQueries } from '@/test/render';
import { setTestSession, testSession } from '@/test/session';
import TasksLayout from './layout';
import TasksPage from './page';

/**
 * /tasks is parked behind the `tasks` flag (T003).
 * The layout and the page both check the flag (they render in parallel), so both are tested.
 */

function signInWith(features: Features) {
  setTestSession(testSession());
  // With the flag off there are no task handlers: a request for a task fails the test.
  server.use(featuresHandler(features), ...(features.tasks ? taskHandlers : []));
}

const tasksPage = () => TasksPage({ searchParams: Promise.resolve({}) });

/** Renders the page's output with the flags the (main) layout would provide. */
function renderPage(ui: React.ReactNode, features: Features) {
  return renderWithProviders(<FeaturesProvider features={features}>{ui}</FeaturesProvider>);
}

describe('Tasks route with the tasks flag off', () => {
  it.each([
    ['both flags off', { projects: false, tasks: false }],
    ['only projects on', { projects: true, tasks: false }],
  ])('is not-found (%s), without asking the backend for any task', async (_, features) => {
    signInWith(features);
    const requests = recordRequests();

    expect(await accessFallbackStatus(TasksLayout({ children: <p>Tasks</p> }))).toBe(404);
    expect(await accessFallbackStatus(tasksPage())).toBe(404);

    // Only the flags were read (once per check here: React `cache` doesn't dedupe in tests).
    expect(requests).toContain('GET /features');
    expect(requests.filter((request) => request !== 'GET /features')).toEqual([]);
  });
});

describe('Tasks route with the tasks flag on', () => {
  it('renders the layout children', async () => {
    signInWith({ projects: false, tasks: true });

    const ui = await TasksLayout({ children: <p>Tasks content</p> });
    renderPage(ui, { projects: false, tasks: true });

    expect(screen.getByText('Tasks content')).toBeInTheDocument();
  });

  it('lists the tasks as before, with their project, when projects are on too', async () => {
    const features = { projects: true, tasks: true };
    signInWith(features);

    const { queryClient } = renderPage(await tasksPage(), features);

    expect(screen.getByRole('heading', { name: 'Tasks' })).toBeInTheDocument();
    expect(screen.getByText('Manage tasks across all projects')).toBeInTheDocument();
    expect(await screen.findByText('Pay the carpenter')).toBeInTheDocument();
    expect(screen.getByText('Kitchen renovation')).toBeInTheDocument();
    // The list renders the server's page at once and refetches it in the browser.
    await waitForQueries(queryClient, ['tasks']);
  });

  it('lists the tasks without mentioning projects when only tasks are on', async () => {
    const features = { projects: false, tasks: true };
    signInWith(features);

    const { queryClient } = renderPage(await tasksPage(), features);

    expect(screen.getByText('Manage your tasks')).toBeInTheDocument();
    expect(await screen.findByText('Pay the carpenter')).toBeInTheDocument();
    // The task belongs to a project, but its name isn't shown while Projects is parked.
    expect(screen.queryByText('Kitchen renovation')).not.toBeInTheDocument();
    expect(screen.queryByText(/project/i)).not.toBeInTheDocument();
    await waitForQueries(queryClient, ['tasks']);
  });
});
