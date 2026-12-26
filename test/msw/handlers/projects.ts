import type { DefaultBodyType } from 'msw';
import { http, HttpResponse } from 'msw/http';
import type { Project, ProjectListview } from '@/lib/api/service/project-service';
import { apiUrl } from '../../api';
import { apiError, apiOk, requireAuth } from '../responses';

/**
 * Projects are parked behind the `projects` flag (task T003), so these handlers are
 * NOT in the default list: with the flag off, any request to /projects* has no
 * handler and fails the test. Tests that turn the flag on add them:
 * `server.use(...projectHandlers)`.
 */

export const projectOptionFixtures = [{ id: 'project-1', name: 'Kitchen renovation' }];

export const projectListFixtures: ProjectListview[] = [
  {
    id: 'project-1',
    name: 'Kitchen renovation',
    status: 'IN_PROGRESS',
    priority: 'HIGH',
    budget: 250_000,
    startDate: '2026-11-01',
    endDate: '2027-02-28',
    createdAt: '2026-11-01T09:00:00',
    totalTasks: 3,
  },
];

export const projectFixtures: Project[] = [
  {
    ...projectListFixtures[0],
    description: 'New cabinets and worktops',
    progress: 40,
    tags: [],
    tasks: [],
    goals: [],
    financeTransactions: [],
    updatedAt: '2026-12-01T09:00:00',
  },
];

export const projectHandlers = [
  // Registered before /projects/:projectId so "options" isn't taken for an id.
  // The backend returns the options unwrapped (a plain list).
  http.get(apiUrl('/projects/options'), ({ request }) => {
    const denied = requireAuth(request);
    if (denied) return denied;
    return HttpResponse.json(projectOptionFixtures);
  }),
  http.get(apiUrl('/projects'), ({ request }) => {
    const denied = requireAuth(request);
    if (denied) return denied;
    return apiOk({
      content: projectListFixtures,
      totalElements: projectListFixtures.length,
      totalPages: 1,
      size: 10,
      number: 0,
      first: true,
      last: true,
      empty: projectListFixtures.length === 0,
    });
  }),
  http.get<{ projectId: string }, never, DefaultBodyType>(apiUrl('/projects/:projectId'), ({ request, params }) => {
    const denied = requireAuth(request);
    if (denied) return denied;
    const project = projectFixtures.find((p) => p.id === params.projectId);
    return project
      ? apiOk(project)
      : apiError(404, `Project not found with id: ${params.projectId}`, `/api/v1/projects/${params.projectId}`);
  }),
];
