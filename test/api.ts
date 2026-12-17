/**
 * Base URL of the backend API in unit tests.
 *
 * test/setup.ts sets `API_BASE_URL` to this value, so the server
 * API client sends its requests here and MSW answers them. `.test` is a
 * reserved domain: nothing real can ever be reached by mistake.
 */
export const TEST_API_BASE_URL = 'http://api.test/api/v1';

/** Full URL of a backend endpoint, for MSW handlers: `apiUrl('/goals/:goalId')`. */
export function apiUrl(path: string): string {
  return `${TEST_API_BASE_URL}${path}`;
}
