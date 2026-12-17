import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterAll, afterEach, beforeAll, vi } from 'vitest';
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

// jsdom has no matchMedia; next-themes and responsive components call it.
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

beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));

afterEach(() => {
  cleanup();
  server.resetHandlers();
  server.events.removeAllListeners();
  setTestSession(null);
});

afterAll(() => server.close());
