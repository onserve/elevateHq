import { HttpResponse } from 'msw/http';
import { TEST_ACCESS_TOKEN } from '../session';

/**
 * Response bodies shaped like the backend's, so the API client and the
 * service functions see in tests exactly what they see in production.
 */

/** A success body: the backend wraps data as `{ code, message, data }`. */
export function apiOk<T>(data: T, init: { status?: number; message?: string } = {}) {
  const status = init.status ?? 200;
  return HttpResponse.json({ code: status, message: init.message ?? 'OK', data }, { status });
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

/** An error body like the backend's RestExceptionHandler: `{ status, error, message, path }`. */
export function apiError(status: number, message: string, path = '') {
  return HttpResponse.json(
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
export function requireAuth(request: Request) {
  if (request.headers.get('Authorization') !== `Bearer ${TEST_ACCESS_TOKEN}`) {
    return apiError(401, 'Full authentication is required to access this resource');
  }
  return undefined;
}
