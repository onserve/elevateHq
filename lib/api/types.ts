/**
 * Types for the backend's API, read from the generated `schema.d.ts`.
 *
 * `schema.d.ts` is generated from `openapi.json`, the backend's own description of its API
 * (`pnpm api:sync && pnpm api:types`). Never write request or response types by hand: name the
 * operation (its `operationId`, e.g. `getGoalById`) or the schema instead. See TESTING.md,
 * "Types from the API contract".
 */
import type { components, operations } from './schema';

export type OperationId = keyof operations;

/** A named schema of the API: `Schema<'GoalResponse'>`. */
export type Schema<Name extends keyof components['schemas']> = components['schemas'][Name];

/** The error body the backend returns for 4xx and 5xx (RestExceptionHandler). */
export type ApiErrorBody = Schema<'ApiError'>;

type JsonContent<Response> = Response extends { content: { 'application/json': infer Body } }
  ? Body
  : never;

type SuccessStatus<Op extends OperationId> = Extract<
  keyof operations[Op]['responses'],
  200 | 201 | 202 | 204
>;

/**
 * The JSON body of an operation's success response, exactly as the backend sends it (most are
 * wrapped as `{ code, message, data }`). Use it to type MSW handlers.
 */
export type ResponseBody<Op extends OperationId> = JsonContent<
  operations[Op]['responses'][SuccessStatus<Op>]
>;

/**
 * What `serverApi` resolves to for an operation: the `data` of the `{ code, message, data }`
 * wrapper, or the whole body for the few unwrapped endpoints, or `void` when there is no JSON
 * body (204).
 */
export type ApiData<Op extends OperationId> = [ResponseBody<Op>] extends [never]
  ? void
  : ResponseBody<Op> extends { data?: infer Data }
    ? Exclude<Data, undefined>
    : ResponseBody<Op>;

/** The JSON request body of an operation (`never` when it takes none). */
export type RequestBody<Op extends OperationId> = JsonContent<
  NonNullable<operations[Op]['requestBody']>
>;

/** The query parameters of an operation. */
export type QueryParams<Op extends OperationId> = NonNullable<
  operations[Op]['parameters']['query']
>;

/** The path parameters of an operation, as strings (how MSW and URLs see them). */
export type PathParams<Op extends OperationId> = {
  [Name in keyof NonNullable<operations[Op]['parameters']['path']>]: string;
};
