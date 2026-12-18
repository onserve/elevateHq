import { describe, expectTypeOf, it } from 'vitest';
import type { ApiData, PathParams, QueryParams, RequestBody, ResponseBody, Schema } from './types';

// Type-level checks: `pnpm typecheck` fails if a helper resolves to the wrong type.
// (Vitest runs the file too; the assertions cost nothing at runtime.)
describe('API type helpers', () => {
  it('ApiData unwraps the { code, message, data } wrapper', () => {
    expectTypeOf<ApiData<'getGoalById'>>().toEqualTypeOf<Schema<'GoalResponse'>>();
    expectTypeOf<ApiData<'getGoalOptions'>>().toEqualTypeOf<Schema<'GoalOption'>[]>();
  });

  it('ApiData is the whole body for an unwrapped endpoint', () => {
    expectTypeOf<ApiData<'getFeatures'>>().toEqualTypeOf<Schema<'FeaturesResponse'>>();
  });

  it('ApiData is void for a 204 without a body', () => {
    expectTypeOf<ResponseBody<'deleteGoal'>>().toBeNever();
    expectTypeOf<ApiData<'deleteGoal'>>().toEqualTypeOf<void>();
    // @ts-expect-error: there is no data to hold.
    const data: ApiData<'deleteGoal'> = 42;
    void data;
  });

  it('RequestBody, QueryParams and PathParams read the operation', () => {
    expectTypeOf<RequestBody<'createGoal'>>().toEqualTypeOf<Schema<'GoalRequest'>>();
    expectTypeOf<RequestBody<'getGoalById'>>().toBeNever();
    expectTypeOf<QueryParams<'getGoalsPaginated'>>().toHaveProperty('page');
    expectTypeOf<PathParams<'getGoalById'>>().toEqualTypeOf<{ id: string }>();
  });
});
