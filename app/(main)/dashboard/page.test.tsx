import { screen } from '@testing-library/react';
import { http } from 'msw/http';
import { describe, expect, it, vi } from 'vitest';
import { FeaturesProvider } from '@/components/providers/features-provider';
import type { DashboardStats } from '@/lib/api/service/dashboard-service';
import type { DocumentRecord } from '@/lib/api/service/document-service';
import type { Features } from '@/lib/features';
import { apiUrl } from '@/test/api';
import { projectHandlers } from '@/test/msw/handlers/projects';
import { recordRequests } from '@/test/msw/requests';
import { apiOk, requireAuth } from '@/test/msw/responses';
import { server } from '@/test/msw/server';
import { renderWithProviders } from '@/test/render';
import { setTestSession, testSession } from '@/test/session';
import DashboardPage from './page';

// The quick actions navigate with useRouter(), which needs the App Router.
vi.mock('next/navigation', async (importOriginal) => ({
  ...(await importOriginal<typeof import('next/navigation')>()),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn(), back: vi.fn(), forward: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => '/dashboard',
}));

const stats: DashboardStats = {
  activeProjects: 2,
  projectsDueThisMonth: 1,
  totalDocuments: 4,
  processingDocuments: 0,
  monthlyRevenue: 120_000,
  revenueChangePercent: 5,
};

const recentDocument: DocumentRecord = {
  id: 'doc-1',
  filename: 'mpesa-november.pdf',
  uploadedDate: '2026-12-01T09:00:00',
  status: 'COMPLETED',
  extractedTransactions: 12,
  selectedTransactions: 0,
  source: 'UPLOAD',
  confidenceScore: 0.9,
};

// The dashboard's own endpoints. Projects handlers are added only where the flag is on:
// with it off, a /projects request has no handler and fails the test (test/setup.ts).
const dashboardHandlers = [
  http.get(apiUrl('/dashboard/stats'), ({ request }) => requireAuth(request) ?? apiOk(stats)),
  http.get(
    apiUrl('/documents'),
    ({ request }) =>
      requireAuth(request) ??
      apiOk({
        content: [recentDocument],
        totalElements: 1,
        totalPages: 1,
        size: 5,
        number: 0,
        first: true,
        last: true,
        empty: false,
      }),
  ),
];

/**
 * Renders the dashboard as the (main) layout would, with these flags, and waits until
 * its data has loaded. Returns the backend requests it made.
 */
async function renderDashboard(features: Features) {
  setTestSession(testSession());
  server.use(...dashboardHandlers);
  if (features.projects) server.use(...projectHandlers);
  const requests = recordRequests();

  const ui = await DashboardPage();
  renderWithProviders(<FeaturesProvider features={features}>{ui}</FeaturesProvider>);

  // Statements KPI (stats) and the statements feed (documents) have loaded.
  expect(await screen.findByText('4')).toBeInTheDocument();
  expect(await screen.findByText('mpesa-november.pdf')).toBeInTheDocument();
  if (features.projects) {
    expect(await screen.findByText('Kitchen renovation')).toBeInTheDocument();
  }
  return requests;
}

const parkedRequests = (requests: string[]) =>
  requests.filter((request) => /^GET \/(projects|tasks)\b/.test(request));

describe('Dashboard with Projects and Tasks parked', () => {
  it.each([
    ['both flags off', { projects: false, tasks: false }],
    ['only tasks on', { projects: false, tasks: true }],
  ])('makes no projects or tasks requests and shows no projects (%s)', async (_, features) => {
    const requests = await renderDashboard(features);

    expect(parkedRequests(requests)).toEqual([]);
    expect(requests.sort()).toEqual(['GET /dashboard/stats', 'GET /documents?page=0&size=5', 'GET /features']);

    // No Active Projects KPI or projects feed, no New Project button or quick action.
    expect(screen.queryByText('Active Projects')).not.toBeInTheDocument();
    expect(screen.queryByText('Kitchen renovation')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /New Project/ })).not.toBeInTheDocument();
    // The summary leaves out the project due this month.
    expect(screen.getByText("You're all caught up — great work!")).toBeInTheDocument();
    expect(screen.queryByText(/project/i)).not.toBeInTheDocument();

    // What isn't parked is still there.
    expect(screen.getByText('Statements', { selector: 'p' })).toBeInTheDocument();
    expect(screen.getByText('Monthly Revenue')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /Upload Doc|View Finance|Set a Goal/ })).toHaveLength(3);
  });
});

describe('Dashboard with Projects on', () => {
  it('shows everything as before with both flags on', async () => {
    const requests = await renderDashboard({ projects: true, tasks: true });

    expect(parkedRequests(requests)).toEqual(['GET /projects?sort=updatedAt%2Cdesc&size=5']);
    expect(screen.getAllByText('Active Projects')).toHaveLength(2); // KPI card and feed
    expect(screen.getAllByRole('button', { name: /New Project/ })).toHaveLength(2); // header and quick action
    expect(screen.getByText('1 project')).toBeInTheDocument(); // "You have 1 project due this month."
    expect(screen.getByText('3 tasks')).toBeInTheDocument();
  });

  it('shows projects without task counts when only projects are on', async () => {
    const requests = await renderDashboard({ projects: true, tasks: false });

    expect(parkedRequests(requests)).toEqual(['GET /projects?sort=updatedAt%2Cdesc&size=5']);
    expect(screen.getAllByText('Active Projects')).toHaveLength(2);
    expect(screen.queryByText('3 tasks')).not.toBeInTheDocument();
  });
});
