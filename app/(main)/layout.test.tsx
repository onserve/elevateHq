import { screen, within } from '@testing-library/react';
import { http } from 'msw/http';
import { describe, expect, it, vi } from 'vitest';
import { apiUrl } from '@/test/api';
import { featuresHandler } from '@/test/msw/handlers/features';
import { recordRequests } from '@/test/msw/requests';
import { apiError } from '@/test/msw/responses';
import { server } from '@/test/msw/server';
import { renderWithProviders } from '@/test/render';
import { setTestSession, testSession } from '@/test/session';
import MainLayout from './layout';

vi.mock('next/navigation', async (importOriginal) => ({
  ...(await importOriginal<typeof import('next/navigation')>()),
  usePathname: () => '/dashboard',
}));

// DashboardHeader is an async Server Component, which React can't render in a unit test
// (TESTING.md). It has no navigation and doesn't read the flags, so a stand-in will do.
vi.mock('@/components/dashboard/header', () => ({
  DashboardHeader: () => <header>Header</header>,
}));
// The floating widgets load their own data (release notes, chat) and have no navigation.
vi.mock('@/components/feedback/feedback-widget', () => ({ FeedbackWidget: () => null }));
vi.mock('@/components/agent/ai-assistant-float', () => ({ AiAssistantFloat: () => <div>AI button</div> }));

/** The layout is an async Server Component: await it (it reads the flags), then render it. */
async function renderLayout() {
  setTestSession(testSession());
  const ui = await MainLayout({ children: <p>Page content</p> });
  return renderWithProviders(ui);
}

/** Link names of the desktop sidebar and of the mobile bottom bar, in that order. */
function navLinkNames() {
  return screen.getAllByRole('navigation').map((nav) =>
    within(nav)
      .getAllByRole('link')
      .map((link) => link.textContent),
  );
}

const PARKED_NAV = [
  ['Dashboard', 'Statements', 'Finance', 'Goals', 'Settings'],
  ['Home', 'Statements', 'Finance', 'Goals', 'Settings'],
];

describe('(main) layout: parked features in the navigation', () => {
  it('reads the flags once and hides Projects and Tasks with the backend defaults', async () => {
    const requests = recordRequests();

    await renderLayout();

    expect(navLinkNames()).toEqual(PARKED_NAV);
    expect(screen.getByText('Page content')).toBeInTheDocument();
    expect(screen.getByText('AI button')).toBeInTheDocument();
    expect(requests).toEqual(['GET /features']);
  });

  it('shows Projects and Tasks when the backend turns both on', async () => {
    server.use(featuresHandler({ projects: true, tasks: true }));

    await renderLayout();

    expect(navLinkNames()).toEqual([
      ['Dashboard', 'Statements', 'Projects', 'Finance', 'Goals', 'Tasks', 'Settings'],
      ['Home', 'Statements', 'Projects', 'Finance', 'Goals', 'Tasks', 'Settings'],
    ]);
  });

  it('shows only the feature the backend turns on', async () => {
    server.use(featuresHandler({ projects: false, tasks: true }));

    await renderLayout();

    expect(navLinkNames()).toEqual([
      ['Dashboard', 'Statements', 'Finance', 'Goals', 'Tasks', 'Settings'],
      ['Home', 'Statements', 'Finance', 'Goals', 'Tasks', 'Settings'],
    ]);
  });

  it('keeps Projects and Tasks hidden and still renders the page when the flags cannot be read', async () => {
    const requests = recordRequests();
    server.use(http.get(apiUrl('/features'), () => apiError(500, 'Database unavailable')));
    // getFeatures logs the failure; keep the test output quiet.
    vi.spyOn(console, 'warn').mockImplementation(() => {});

    await renderLayout();

    expect(navLinkNames()).toEqual(PARKED_NAV);
    expect(screen.getByText('Page content')).toBeInTheDocument();
    expect(requests).toEqual(['GET /features']);
  });
});
