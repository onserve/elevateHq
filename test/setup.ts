import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterAll, afterEach, beforeAll, beforeEach, vi } from 'vitest';
import { TEST_API_BASE_URL } from './api';
import { server } from './msw/server';
import { setTestSession } from './session';

/**
 * Runs before every test file (vitest.config.mts `setupFiles`).
 */

// The server API client reads this when a test first imports it, so every
// backend call goes to the base URL the MSW handlers are registered on.
process.env.API_BASE_URL = TEST_API_BASE_URL;

// Auth.js needs a running Next.js server and Keycloak. In unit tests `auth()`
// returns the session set with `setTestSession()` (signed out by default).
vi.mock('@/lib/auth/auth', async () => {
  const { getTestSession } = await import('./session');
  return {
    auth: vi.fn(async () => getTestSession()),
    signIn: vi.fn(),
    signOut: vi.fn(),
    handlers: { GET: vi.fn(), POST: vi.fn() },
  };
});

// revalidatePath/revalidateTag only work inside a Next.js request. Service
// functions call them after a mutation; in unit tests they do nothing.
vi.mock('next/cache', async (importOriginal) => ({
  ...(await importOriginal<typeof import('next/cache')>()),
  revalidatePath: vi.fn(),
  revalidateTag: vi.fn(),
}));

// connection() (wait for a real request before going on) throws outside a
// Next.js request. Server functions such as getFeatures call it; in unit tests
// it resolves at once.
vi.mock('next/server', async (importOriginal) => ({
  ...(await importOriginal<typeof import('next/server')>()),
  connection: vi.fn(async () => undefined),
}));

// jsdom has no matchMedia; next-themes and responsive components call it.
// (Server-only test files run in the node environment, without a window.)
if (typeof window !== 'undefined') {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    configurable: true,
    value: (query: string): MediaQueryList => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    }),
  });
}

beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));

// A request with no MSW handler fails at the network level, and the API
// client turns that into a retried "Network error: fetch failed" (or a
// service swallows it). Record such requests and fail the test by name.
// Registered per test because afterEach removes all listeners.
let unhandledRequests: string[] = [];

// Requests a test started and MSW hasn't finished answering (or the client hasn't aborted).
// A test that ends while one is in flight (a client component's query still loading) would
// otherwise have it land in the next test: in its recordRequests() list, or as its failure.
// So afterEach waits for these to finish before it resets anything.
const inFlight = new Map<string, string>();

function settle(requestId: string) {
  inFlight.delete(requestId);
}

beforeEach(() => {
  unhandledRequests = [];
  inFlight.clear();
  server.events.on('request:unhandled', ({ request }) => {
    unhandledRequests.push(`${request.method} ${request.url}`);
  });
  server.events.on('request:start', ({ request, requestId }) => {
    inFlight.set(requestId, `${request.method} ${request.url}`);
    // An aborted request (a timeout, e.g. a handler that waits forever) never ends in MSW.
    if (request.signal.aborted) settle(requestId);
    request.signal.addEventListener('abort', () => settle(requestId), { once: true });
  });
  server.events.on('request:end', ({ requestId }) => settle(requestId));
});

/** Waits until no request is in flight, letting pending work (a query's fetch) start first. */
async function waitForRequestsToSettle(timeoutMs = 2_000) {
  const deadline = Date.now() + timeoutMs;
  let quietTicks = 0;
  // Two quiet macrotasks in a row: a fetch scheduled by a just-finished request had its chance.
  while (quietTicks < 2) {
    await new Promise((resolve) => setImmediate(resolve));
    quietTicks = inFlight.size === 0 ? quietTicks + 1 : 0;
    if (Date.now() > deadline) {
      throw new Error(
        `Request(s) still in flight when the test ended: ${[...inFlight.values()].join(', ')}. ` +
          'Wait for them in the test (e.g. for the query to finish).',
      );
    }
  }
}

afterEach(async () => {
  await waitForRequestsToSettle();
  cleanup();
  server.resetHandlers();
  server.events.removeAllListeners();
  setTestSession(null);

  if (unhandledRequests.length > 0) {
    throw new Error(
      `Request(s) with no MSW handler: ${unhandledRequests.join(', ')}. ` +
        'Add a handler in test/msw/handlers/ or server.use() one in the test.',
    );
  }
});

afterAll(() => server.close());
