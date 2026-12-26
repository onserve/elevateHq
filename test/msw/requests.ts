import { server } from './server';

/**
 * The backend requests sent from now until the end of the test, as
 * `METHOD /path?query` relative to the API base URL (e.g. `GET /features`).
 * Listeners are removed after each test (test/setup.ts).
 */
export function recordRequests(): string[] {
  const requests: string[] = [];
  server.events.on('request:start', ({ request }) => {
    const url = new URL(request.url);
    requests.push(`${request.method} ${url.pathname.replace(/^\/api\/v1/, '')}${url.search}`);
  });
  return requests;
}
