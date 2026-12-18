import { http } from 'msw/http';
import type { Task } from '@/lib/api/service/task-service';
import { apiUrl } from '../../api';
import { apiOk, requireAuth } from '../responses';

/**
 * Tasks are parked behind the `tasks` flag (task T003), so these handlers are NOT in
 * the default list: with the flag off, any request to /tasks* has no handler and
 * fails the test. Tests that turn the flag on add them: `server.use(...taskHandlers)`.
 */

export const taskFixtures: Task[] = [
  {
    id: 'task-1',
    title: 'Pay the carpenter',
    description: 'Second instalment',
    status: 'TODO',
    priority: 'MEDIUM',
    dueDate: '2027-01-15',
    projectId: 'project-1',
    projectName: 'Kitchen renovation',
    tags: [],
    createdAt: '2026-12-01T09:00:00',
    updatedAt: '2026-12-01T09:00:00',
  },
];

export const taskHandlers = [
  http.get(apiUrl('/tasks'), ({ request }) => {
    const denied = requireAuth(request);
    if (denied) return denied;
    return apiOk({
      content: taskFixtures,
      totalElements: taskFixtures.length,
      totalPages: 1,
      size: 10,
      number: 0,
      first: true,
      last: true,
      empty: taskFixtures.length === 0,
    });
  }),
];
