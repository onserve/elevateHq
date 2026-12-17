import type { Session } from 'next-auth';
import { useSession } from 'next-auth/react';
import { describe, expect, it, vi } from 'vitest';
import { auth } from '@/lib/auth/auth';
import { renderHookWithProviders } from './render';
import { getTestSession, setTestSession, TEST_ACCESS_TOKEN, testSession } from './session';

// Checks of the shared test set-up itself. The order of the tests matters:
// each pair changes something in the first test and checks it is gone in the next.

const mockedAuth = vi.mocked(auth as unknown as () => Promise<Session | null>);

describe('test set-up: mocks', () => {
  it('lets a test replace auth() for itself', async () => {
    mockedAuth.mockImplementation(async () => testSession({ user: { id: 'someone-else' } }));

    expect(await auth()).toMatchObject({ user: { id: 'someone-else' } });
  });

  it('gives the next test the default auth() again (mocks do not leak)', async () => {
    expect(await auth()).toBeNull();
  });
});

describe('test set-up: sessions', () => {
  it('signs in for one test with setTestSession', async () => {
    setTestSession(testSession());

    expect(await auth()).toMatchObject({ accessToken: TEST_ACCESS_TOKEN });
  });

  it('starts the next test signed out', async () => {
    expect(getTestSession()).toBeNull();
    expect(await auth()).toBeNull();
  });

  it('keeps the current session when a render helper gets no session option', async () => {
    setTestSession(testSession({ user: { id: 'user-7' } }));

    const { result } = renderHookWithProviders(() => useSession());

    expect(result.current.data?.user.id).toBe('user-7');
    expect(await auth()).toMatchObject({ user: { id: 'user-7' } });
  });

  it('signs out when a render helper gets session: null', async () => {
    setTestSession(testSession());

    const { result } = renderHookWithProviders(() => useSession(), { session: null });

    expect(result.current.status).toBe('unauthenticated');
    expect(await auth()).toBeNull();
  });

  it('gives an expired session no access token, like the real session() callback', () => {
    const expired = testSession({ error: 'RefreshAccessTokenError' });

    expect(expired).toEqual({
      expires: expect.any(String),
      error: 'RefreshAccessTokenError',
      user: { name: 'Test User', email: 'test.user@example.com' },
    });
  });
});
