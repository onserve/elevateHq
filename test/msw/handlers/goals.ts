import { http, HttpResponse } from 'msw/http';
import type { PathParams, RequestBody, Schema } from '@/lib/api/types';
import { apiUrl } from '../../api';
import { apiError, apiOk, requireAuth, type MockBody } from '../responses';

/**
 * Goals the default handlers know about. Tests can import them to assert on. Typed from the API
 * schema, so a fixture that no longer matches the backend fails `pnpm typecheck`.
 */
export const goalFixtures: Schema<'GoalResponse'>[] = [
  {
    id: 'goal-1',
    title: 'Emergency fund',
    description: 'Three months of expenses',
    category: 'FINANCIAL',
    targetValue: 300_000,
    currentValue: 120_000,
    unit: 'KES',
    deadline: '2027-06-30T00:00:00',
    status: 'IN_PROGRESS',
    createdAt: '2026-11-01T09:00:00',
    updatedAt: '2026-12-01T09:00:00',
  },
];

/** What GET /goals/options returns for goalFixtures: `{ id, name }` per goal. */
export const goalOptionFixtures = goalFixtures.map(({ id, title }) => ({ id, name: title }));

/** A goal as GET /goals lists it (GoalListView: fewer fields, plus completion in percent). */
export function goalListItem(goal: Schema<'GoalResponse'>): Schema<'GoalListView'> {
  const { id, title, category, status, targetValue, deadline } = goal;
  const completion =
    targetValue && targetValue > 0
      ? Math.min(Math.trunc(((goal.currentValue ?? 0) * 100) / targetValue), 100)
      : 0;
  return { id, title, category, status, targetValue, deadline, completion };
}

const notFound = (id: string) =>
  apiError(404, `Goal not found with id: ${id}`, `/api/v1/goals/${id}`);

// The type arguments tie each handler to its operation in the API description: path params,
// request body, and a response body that is either the operation's success body or the error body.
export const goalHandlers = [
  http.get<never, never, MockBody<'getGoalsPaginated'>>(apiUrl('/goals'), ({ request }) => {
    const denied = requireAuth(request);
    if (denied) return denied;

    const url = new URL(request.url);
    const page = Number(url.searchParams.get('page') ?? 0);
    const size = Number(url.searchParams.get('size') ?? 20);
    const all = goalFixtures.map(goalListItem);
    const content = all.slice(page * size, (page + 1) * size);
    const totalPages = Math.ceil(all.length / size);
    return apiOk({
      content,
      totalElements: all.length,
      totalPages,
      size,
      number: page,
      first: page === 0,
      last: page >= totalPages - 1,
      empty: content.length === 0,
    });
  }),

  http.get<never, never, MockBody<'getGoalOptions'>>(apiUrl('/goals/options'), ({ request }) => {
    const denied = requireAuth(request);
    if (denied) return denied;

    return apiOk(goalOptionFixtures);
  }),

  http.get<PathParams<'getGoalById'>, never, MockBody<'getGoalById'>>(
    apiUrl('/goals/:id'),
    ({ request, params }) => {
      const denied = requireAuth(request);
      if (denied) return denied;

      const goal = goalFixtures.find((g) => g.id === params.id);
      return goal ? apiOk(goal) : notFound(params.id);
    },
  ),

  http.post<never, RequestBody<'createGoal'>, MockBody<'createGoal'>>(
    apiUrl('/goals'),
    async ({ request }) => {
      const denied = requireAuth(request);
      if (denied) return denied;

      const input = await request.json();
      const now = '2026-12-18T09:00:00';
      return apiOk({ ...input, id: 'goal-new', createdAt: now, updatedAt: now });
    },
  ),

  http.put<PathParams<'updateGoal'>, RequestBody<'updateGoal'>, MockBody<'updateGoal'>>(
    apiUrl('/goals/:id'),
    async ({ request, params }) => {
      const denied = requireAuth(request);
      if (denied) return denied;

      const goal = goalFixtures.find((g) => g.id === params.id);
      if (!goal) return notFound(params.id);
      const input = await request.json();
      return apiOk({ ...goal, ...input, updatedAt: '2026-12-18T09:00:00' });
    },
  ),

  // 204 No Content, like the backend.
  http.delete<PathParams<'deleteGoal'>>(apiUrl('/goals/:id'), ({ request, params }) => {
    const denied = requireAuth(request);
    if (denied) return denied;

    if (!goalFixtures.some((g) => g.id === params.id)) return notFound(params.id);
    return new HttpResponse(null, { status: 204 });
  }),
];
