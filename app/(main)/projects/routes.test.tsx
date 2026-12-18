import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { FeaturesProvider } from '@/components/providers/features-provider';
import type { Features } from '@/lib/features';
import { featuresHandler } from '@/test/msw/handlers/features';
import { projectHandlers } from '@/test/msw/handlers/projects';
import { recordRequests } from '@/test/msw/requests';
import { server } from '@/test/msw/server';
import { accessFallbackStatus } from '@/test/not-found';
import { renderWithProviders, waitForQueries } from '@/test/render';
import { setTestSession, testSession } from '@/test/session';
import ProjectDetailPage from './[id]/page';
import ProjectsLayout from './layout';
import ProjectsPage from './page';

/**
 * /projects and /projects/[id] are parked behind the `projects` flag (T003).
 * The layout and each page check the flag (they render in parallel), so both are tested.
 */

function signInWith(features: Features) {
  setTestSession(testSession());
  // With the flag off there are no project handlers: a request for a project fails the test.
  server.use(featuresHandler(features), ...(features.projects ? projectHandlers : []));
}

const listPage = () => ProjectsPage({ searchParams: Promise.resolve({}) });
const detailPage = (id: string) => ProjectDetailPage({ params: Promise.resolve({ id }) });

/** Renders a page's output with the flags the (main) layout would provide. */
function renderPage(ui: React.ReactNode, features: Features) {
  return renderWithProviders(<FeaturesProvider features={features}>{ui}</FeaturesProvider>);
}

describe('Projects routes with the projects flag off', () => {
  it.each([
    ['both flags off', { projects: false, tasks: false }],
    ['only tasks on', { projects: false, tasks: true }],
  ])('are not-found (%s), without asking the backend for any project', async (_, features) => {
    signInWith(features);
    const requests = recordRequests();

    expect(await accessFallbackStatus(ProjectsLayout({ children: <p>Projects</p> }))).toBe(404);
    expect(await accessFallbackStatus(listPage())).toBe(404);
    expect(await accessFallbackStatus(detailPage('project-1'))).toBe(404);

    // Only the flags were read (once per check here: React `cache` doesn't dedupe in tests).
    expect(requests).toContain('GET /features');
    expect(requests.filter((request) => request !== 'GET /features')).toEqual([]);
  });
});

describe('Projects routes with the projects flag on', () => {
  it('render the layout children', async () => {
    signInWith({ projects: true, tasks: false });

    const ui = await ProjectsLayout({ children: <p>Projects content</p> });
    renderPage(ui, { projects: true, tasks: false });

    expect(screen.getByText('Projects content')).toBeInTheDocument();
  });

  it('list the projects as before, with task counts when tasks are on too', async () => {
    const features = { projects: true, tasks: true };
    signInWith(features);

    const { queryClient } = renderPage(await listPage(), features);

    expect(screen.getByRole('heading', { name: 'Projects' })).toBeInTheDocument();
    expect(await screen.findByText('Kitchen renovation')).toBeInTheDocument();
    expect(screen.getByText(/3 Tasks/)).toBeInTheDocument();
    // The list renders the server's page at once and refetches it in the browser.
    await waitForQueries(queryClient, ['projects']);
  });

  it('list the projects without task counts when only projects are on', async () => {
    const features = { projects: true, tasks: false };
    signInWith(features);

    const { queryClient } = renderPage(await listPage(), features);

    expect(await screen.findByText('Kitchen renovation')).toBeInTheDocument();
    expect(screen.queryByText(/Tasks$/)).not.toBeInTheDocument();
    await waitForQueries(queryClient, ['projects']);
  });

  it('show a project, with Add Task and the Tasks tab only when tasks are on too', async () => {
    const both = { projects: true, tasks: true };
    signInWith(both);
    const first = renderPage(await detailPage('project-1'), both);

    expect(screen.getByRole('heading', { name: 'Kitchen renovation' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Add Task' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Tasks' })).toBeInTheDocument();
    await waitForQueries(first.queryClient);
    first.unmount();

    const projectsOnly = { projects: true, tasks: false };
    signInWith(projectsOnly);
    const { queryClient } = renderPage(await detailPage('project-1'), projectsOnly);

    expect(screen.getByRole('heading', { name: 'Kitchen renovation' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Add Task' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Tasks' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Overview' })).toBeInTheDocument();
    await waitForQueries(queryClient);
  });

  it('still answer not-found for a project that does not exist', async () => {
    signInWith({ projects: true, tasks: true });

    expect(await accessFallbackStatus(detailPage('no-such-project'))).toBe(404);
  });
});
