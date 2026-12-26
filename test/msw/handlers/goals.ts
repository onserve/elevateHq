import { http } from 'msw/http';
import type { Goal } from '@/lib/api/service/goal-service';
import { apiUrl } from '../../api';
import { apiError, apiOk, requireAuth } from '../responses';

/** Goals the default handlers know about. Tests can import them to assert on. */
export const goalFixtures: Goal[] = [
  {
    id: 'goal-1',
    title: 'Emergency fund',
    description: 'Three months of expenses',
    category: 'FINANCIAL',
    targetValue: 300_000,
    currentValue: 120_000,
    unit: 'KES',
    deadline: '2027-06-30',
    status: 'IN_PROGRESS',
    createdAt: '2026-11-01T09:00:00',
    updatedAt: '2026-12-01T09:00:00',
  },
];

/** What GET /goals/options returns for goalFixtures: `{ id, name }` per goal. */
export const goalOptionFixtures = goalFixtures.map((g) => ({ id: g.id, name: g.title }));

export const goalHandlers = [
  // Registered before /goals/:goalId so "options" isn't taken for an id.
  http.get(apiUrl('/goals/options'), ({ request }) => {
    const denied = requireAuth(request);
    if (denied) return denied;
    return apiOk(goalOptionFixtures);
  }),
  http.get(apiUrl('/goals/:goalId'), ({ request, params }) => {
    const denied = requireAuth(request);
    if (denied) return denied;

    const goal = goalFixtures.find((g) => g.id === params.goalId);
    if (!goal) {
      return apiError(404, `Goal not found with id: ${params.goalId}`, `/api/v1/goals/${params.goalId}`);
    }
    return apiOk(goal);
  }),
];
