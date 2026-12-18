'use server';

import { serverApi } from '@/lib/api/server-api-client';
import type { ApiData, QueryParams, RequestBody, Schema } from '@/lib/api/types';
import { revalidatePath } from 'next/cache';

// Types come from the backend's API description (lib/api/schema.d.ts), never by hand.
// See TESTING.md, "Types from the API contract".

/** A goal in full (GET /goals/{id}, and what create and update return). */
export type Goal = Schema<'GoalResponse'>;
/** A goal in the list (GET /goals): fewer fields than `Goal`, plus `completion` in percent. */
export type GoalListItem = Schema<'GoalListView'>;
/** A page of the goal list. */
export type GoalPage = ApiData<'getGoalsPaginated'>;
/** The body of POST /goals and PUT /goals/{id}. */
export type GoalRequest = RequestBody<'createGoal'>;
/** A goal to pick in a select (GET /goals/options). */
export type GoalOption = Schema<'GoalOption'>;

/** Paging for the goal list. `sort` also takes one string, such as `'createdAt,desc'`. */
export type PageRequest = Omit<QueryParams<'getGoalsPaginated'>, 'sort'> & {
  sort?: string | string[];
};

export async function getGoals(params?: PageRequest): Promise<GoalPage> {
  const queryParams = new URLSearchParams();

  // `||`: an empty sort would send `sort=`.
  const sort = params?.sort || 'createdAt,desc';
  (Array.isArray(sort) ? sort : [sort]).forEach((sortItem) => queryParams.append('sort', sortItem));
  if (params?.page !== undefined) queryParams.set('page', params.page.toString());
  if (params?.size !== undefined) queryParams.set('size', params.size.toString());

  const response = await serverApi.get<GoalPage>(`/goals?${queryParams.toString()}`);
  return response.data;
}

export async function createGoal(input: GoalRequest): Promise<Goal> {
  const response = await serverApi.post<ApiData<'createGoal'>>('/goals', input);
  revalidatePath('/goals');
  return response.data;
}

export async function updateGoal(goalId: string, input: RequestBody<'updateGoal'>): Promise<Goal> {
  const response = await serverApi.put<ApiData<'updateGoal'>>(`/goals/${goalId}`, input);
  revalidatePath('/goals');
  revalidatePath(`/goals/${goalId}`);
  return response.data;
}

export async function deleteGoal(goalId: string): Promise<void> {
  // 204 No Content.
  await serverApi.delete<ApiData<'deleteGoal'>>(`/goals/${goalId}`);
  revalidatePath('/goals');
}

export async function getGoalDetails(goalId: string): Promise<Goal> {
  const response = await serverApi.get<ApiData<'getGoalById'>>(`/goals/${goalId}`);
  return response.data;
}

export async function getGoalOptions(): Promise<GoalOption[]> {
  const response = await serverApi.get<ApiData<'getGoalOptions'>>('/goals/options');
  return response.data;
}
