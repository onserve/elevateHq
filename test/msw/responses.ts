import { HttpResponse } from 'msw/http';
import type { ApiErrorBody, OperationId, ResponseBody } from '@/lib/api/types';
import { TEST_ACCESS_TOKEN } from '../session';

/**
 * Response bodies shaped like the backend's, so the API client and the
 * service functions see in tests exactly what they see in production.
 */

/** The backend's success wrapper (`ApiResponse` in onserve). */
export interface ApiEnvelope<T> {
  code: number;
  message: string;
  data: T;
}

/**
 * A success body: the backend wraps data as `{ code, message, data }`. In a handler typed with
 * `ResponseBody<'operationId'>` (see goals.ts), TypeScript checks `data` against the API schema.
 */
export function apiOk<T>(data: T, init: { status?: number; message?: string } = {}) {
  const status = init.status ?? 200;
  return HttpResponse.json<ApiEnvelope<T>>(
    { code: status, message: init.message ?? 'OK', data },
    { status },
  );
}

const REASONS: Record<number, string> = {
  400: 'Bad Request',
  401: 'Unauthorized',
  403: 'Forbidden',
  404: 'Not Found',
  409: 'Conflict',
  422: 'Unprocessable Entity',
  500: 'Internal Server Error',
};

/**
 * The error body as the backend builds it: the `ApiError` schema with the fields it
 * always sets. (Stricter than the schema, so a success body can't pass for an error body.)
 */
export type ApiErrorResponse = ApiErrorBody &
  Required<Pick<ApiErrorBody, 'timestamp' | 'status' | 'error' | 'message' | 'path'>>;

/**
 * The response body type for an MSW handler of an operation: its success body or the error body.
 * `http.get<PathParams<'getGoalById'>, never, MockBody<'getGoalById'>>(...)`
 */
export type MockBody<Op extends OperationId> = ResponseBody<Op> | ApiErrorResponse;

/** An error body like the backend's: the `ApiError` schema. */
export function apiError(status: number, message: string, path = '') {
  return HttpResponse.json<ApiErrorResponse>(
    {
      timestamp: '2026-01-01T00:00:00',
      status,
      error: REASONS[status] ?? 'Error',
      message,
      path,
    },
    { status },
  );
}

/**
 * The backend answers 401 when the bearer token is missing or wrong. Call at
 * the top of a handler: `const denied = requireAuth(request); if (denied) return denied;`
 */
export function requireAuth(request: Request): HttpResponse<never> | undefined {
  if (request.headers.get('Authorization') !== `Bearer ${TEST_ACCESS_TOKEN}`) {
    // `never`: a refusal fits any handler and doesn't decide the handler's inferred body type.
    return apiError(401, 'Authentication is required to access this resource') as HttpResponse<never>;
  }
  return undefined;
}
