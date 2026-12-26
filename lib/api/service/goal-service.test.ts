import { http } from 'msw/http';
import { revalidatePath } from 'next/cache';
import { beforeEach, describe, expect, it } from 'vitest';
import { ApiError } from '@/lib/api/server-api-client';
import { apiUrl } from '@/test/api';
import { goalFixtures, goalListItem } from '@/test/msw/handlers/goals';
import { apiError } from '@/test/msw/responses';
import { server } from '@/test/msw/server';
import { setTestSession, testSession } from '@/test/session';
import {
  createGoal,
  deleteGoal,
  getGoalDetails,
  getGoalOptions,
  getGoals,
  updateGoal,
  type GoalRequest,
} from './goal-service';

/** Requests sent from now until the end of the test (copies, so their bodies can be read). */
function recordRequests(): Request[] {
  const requests: Request[] = [];
  server.events.on('request:start', ({ request }) => {
    requests.push(request.clone());
  });
  return requests;
}

const newGoal: GoalRequest = {
  title: 'Pay off the car loan',
  category: 'FINANCIAL',
  status: 'NOT_STARTED',
  targetValue: 450_000,
  unit: 'KES',
};

describe('goal-service', () => {
  beforeEach(() => {
    setTestSession(testSession());
  });

  describe('getGoals', () => {
    it('asks for the newest goals first by default and returns the unwrapped page', async () => {
      const requests = recordRequests();

      const page = await getGoals();

      expect(new URL(requests[0].url).searchParams.getAll('sort')).toEqual(['createdAt,desc']);
      expect(page.content).toEqual(goalFixtures.map(goalListItem));
      expect(page).toMatchObject({ number: 0, totalElements: 1, first: true, last: true });
    });

    it('sends page, size and every sort criterion as query parameters', async () => {
      const requests = recordRequests();

      const page = await getGoals({ page: 1, size: 5, sort: ['status,asc', 'title,asc'] });

      const query = new URL(requests[0].url).searchParams;
      expect(query.get('page')).toBe('1');
      expect(query.get('size')).toBe('5');
      expect(query.getAll('sort')).toEqual(['status,asc', 'title,asc']);
      expect(page).toMatchObject({ number: 1, size: 5, empty: true });
    });
  });

  it('getGoalDetails returns the goal', async () => {
    await expect(getGoalDetails('goal-1')).resolves.toEqual(goalFixtures[0]);
  });

  it('getGoalDetails reports a missing goal as a 404 ApiError', async () => {
    const error = await getGoalDetails('missing').catch((e: unknown) => e);

    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 404, message: 'Goal not found with id: missing' });
  });

  it('getGoalOptions returns id and name pairs', async () => {
    await expect(getGoalOptions()).resolves.toEqual([{ id: 'goal-1', name: 'Emergency fund' }]);
  });

  it('createGoal posts the request body and returns the created goal', async () => {
    const requests = recordRequests();

    const created = await createGoal(newGoal);

    expect(requests[0].method).toBe('POST');
    expect(await requests[0].json()).toEqual(newGoal);
    expect(created).toMatchObject({ ...newGoal, id: 'goal-new' });
    expect(revalidatePath).toHaveBeenCalledWith('/goals');
  });

  it('createGoal passes on a validation error without retrying', async () => {
    const requests = recordRequests();
    server.use(http.post(apiUrl('/goals'), () => apiError(400, 'Goal title is required')));

    await expect(createGoal({ ...newGoal, title: '' })).rejects.toMatchObject({
      status: 400,
      message: 'Goal title is required',
    });
    expect(requests).toHaveLength(1);
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it('updateGoal puts the request body and returns the updated goal', async () => {
    const updated = await updateGoal('goal-1', { ...newGoal, title: 'Bigger emergency fund' });

    expect(updated).toMatchObject({ id: 'goal-1', title: 'Bigger emergency fund' });
    expect(revalidatePath).toHaveBeenCalledWith('/goals/goal-1');
  });

  it('updateGoal reports a goal the user does not own as a 404 ApiError', async () => {
    await expect(updateGoal('someone-elses-goal', newGoal)).rejects.toMatchObject({ status: 404 });
  });

  it('deleteGoal accepts the 204 with no body', async () => {
    const requests = recordRequests();

    await expect(deleteGoal('goal-1')).resolves.toBeUndefined();

    expect(requests[0].method).toBe('DELETE');
    expect(revalidatePath).toHaveBeenCalledWith('/goals');
  });
});
