import { waitFor } from '@testing-library/react';
import { http } from 'msw/http';
import { getURLFromRedirectError } from 'next/dist/client/components/redirect';
import { isRedirectError, type RedirectError } from 'next/dist/client/components/redirect-error';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/lib/api/server-api-client';
import { apiUrl } from '@/test/api';
import { goalFixtures } from '@/test/msw/handlers/goals';
import { apiError } from '@/test/msw/responses';
import { server } from '@/test/msw/server';
import { renderHookWithProviders } from '@/test/render';
import { testSession } from '@/test/session';
import { useGoalDetails } from './use-goals';

describe('useGoalDetails', () => {
  it('loads the goal from the backend, unwrapping the response envelope', async () => {
    const { result } = renderHookWithProviders(() => useGoalDetails('goal-1'), {
      session: testSession(),
    });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toEqual(goalFixtures[0]);
  });

  it('reports a goal that does not exist as an ApiError with the backend message', async () => {
    const { result } = renderHookWithProviders(() => useGoalDetails('missing-goal'), {
      session: testSession(),
    });

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.error).toBeInstanceOf(ApiError);
    expect(result.current.error).toMatchObject({
      status: 404,
      message: 'Goal not found with id: missing-goal',
    });
  });

  it("reports a goal the user doesn't own as a 403 ApiError", async () => {
    server.use(
      http.get(apiUrl('/goals/:goalId'), () =>
        apiError(403, 'You do not have access to this goal'),
      ),
    );

    const { result } = renderHookWithProviders(() => useGoalDetails('goal-1'), {
      session: testSession(),
    });

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.error).toMatchObject({
      status: 403,
      message: 'You do not have access to this goal',
    });
  });

  describe('when the backend fails', () => {
    afterEach(() => {
      vi.useRealTimers();
    });

    it('retries a server error three times, then reports it as an ApiError', async () => {
      // serverApi waits 1 s, 2 s and 4 s between retries: fake those timers.
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
      const requests = recordRequests();
      server.use(http.get(apiUrl('/goals/:goalId'), () => apiError(500, 'Database unavailable')));

      const { result } = renderHookWithProviders(() => useGoalDetails('goal-1'), {
        session: testSession(),
      });

      await vi.waitFor(
        async () => {
          await vi.advanceTimersByTimeAsync(1_000);
          expect(result.current.isError).toBe(true);
        },
        { timeout: 2_000 },
      );
      expect(result.current.error).toBeInstanceOf(ApiError);
      expect(result.current.error).toMatchObject({ status: 500, message: 'Database unavailable' });
      expect(requests).toHaveLength(4);
    });
  });

  it('does not call the backend until there is a goal id', async () => {
    const requests = recordRequests();

    const { result } = renderHookWithProviders(() => useGoalDetails(undefined), {
      session: testSession(),
    });

    // Give a query that wrongly started the time to send its request.
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(result.current.fetchStatus).toBe('idle');
    expect(result.current.data).toBeUndefined();
    expect(requests).toEqual([]);
  });

  it('sends a signed-out user to / without calling the backend', async () => {
    const requests = recordRequests();

    const { result } = renderHookWithProviders(() => useGoalDetails('goal-1'), { session: null });

    await waitFor(() => expect(result.current.isError).toBe(true));
    const error = result.current.error;
    expect(isRedirectError(error)).toBe(true);
    expect(getURLFromRedirectError(error as RedirectError)).toBe('/');
    expect(requests).toEqual([]);
  });
});

describe('useGoalDetails with a session that could not be refreshed', () => {
  it('sends the user to / without calling the backend', async () => {
    const requests = recordRequests();

    const { result } = renderHookWithProviders(() => useGoalDetails('goal-1'), {
      session: testSession({ error: 'RefreshAccessTokenError' }),
    });

    await waitFor(() => expect(result.current.isError).toBe(true));
    const error = result.current.error;
    expect(isRedirectError(error)).toBe(true);
    expect(getURLFromRedirectError(error as RedirectError)).toBe('/');
    expect(requests).toEqual([]);
  });
});

/** URLs of the backend requests sent from now until the end of the test. */
function recordRequests(): string[] {
  const urls: string[] = [];
  server.events.on('request:start', ({ request }) => {
    urls.push(request.url);
  });
  return urls;
}
