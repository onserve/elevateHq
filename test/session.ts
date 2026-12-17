import type { Session } from 'next-auth';

/**
 * Sessions in unit tests.
 *
 * `@/lib/auth/auth` is mocked for every test (test/setup.ts): its `auth()`
 * returns whatever `setTestSession()` stored last. Tests start signed out;
 * the store is reset after each test.
 *
 * `renderWithProviders(ui, { session })` sets this for you and also passes
 * the same session to next-auth's `SessionProvider`, so server code
 * (`auth()`, the API client) and client code (`useSession()`) agree.
 */

let currentSession: Session | null = null;

/** The access token every test session carries. MSW handlers can check it. */
export const TEST_ACCESS_TOKEN = 'test-access-token';

/**
 * A signed-in session with dummy values. Override any field.
 *
 * With `error: 'RefreshAccessTokenError'` (the access token could not be
 * refreshed) it returns what the real `session()` callback returns then
 * (lib/auth/auth.config.ts): no access token or `expiresAt`, no user id or roles,
 * only Auth.js's default name and email.
 */
export function testSession(overrides: Partial<Session> = {}): Session {
  const { user, ...rest } = overrides;

  if (rest.error === 'RefreshAccessTokenError') {
    // The real session has no `user.id` here either, although the type says it has.
    return {
      expires: rest.expires ?? '2099-01-01T00:00:00.000Z',
      error: rest.error,
      user: {
        name: user?.name ?? 'Test User',
        email: user?.email ?? 'test.user@example.com',
      },
    } as Session;
  }

  return {
    expires: '2099-01-01T00:00:00.000Z',
    accessToken: TEST_ACCESS_TOKEN,
    expiresAt: 4_070_908_800, // 2099-01-01, seconds
    ...rest,
    user: {
      id: 'user-1',
      name: 'Test User',
      email: 'test.user@example.com',
      roles: ['user'],
      ...user,
    },
  };
}

/** Sets the session that the mocked `auth()` returns. `null` means signed out. */
export function setTestSession(session: Session | null): void {
  currentSession = session;
}

/** The session the mocked `auth()` returns right now. */
export function getTestSession(): Session | null {
  return currentSession;
}
