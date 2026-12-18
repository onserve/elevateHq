import { delay } from 'msw';
import { http, HttpResponse } from 'msw/http';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { apiUrl } from '@/test/api';
import { featuresHandler } from '@/test/msw/handlers/features';
import { recordRequests } from '@/test/msw/requests';
import { apiError } from '@/test/msw/responses';
import { server } from '@/test/msw/server';
import { accessFallbackStatus } from '@/test/not-found';
import { setTestSession, testSession } from '@/test/session';
import { getFeatures, requireFeature } from './feature-service';

const ALL_OFF = { projects: false, tasks: false };

describe('getFeatures', () => {
  it('turns every parked feature off with the backend defaults', async () => {
    setTestSession(testSession());
    const requests = recordRequests();

    expect(await getFeatures()).toEqual(ALL_OFF);
    expect(requests).toEqual(['GET /features']);
  });

  it('turns on only the features the backend turns on', async () => {
    setTestSession(testSession());
    server.use(featuresHandler({ projects: true, tasks: false }));
    expect(await getFeatures()).toEqual({ projects: true, tasks: false });

    server.use(featuresHandler({ projects: false, tasks: true }));
    expect(await getFeatures()).toEqual({ projects: false, tasks: true });
  });

  describe('treats parked features as off when the request fails', () => {
    afterEach(() => {
      vi.useRealTimers();
    });

    it('on a server error, without retrying', async () => {
      setTestSession(testSession());
      const requests = recordRequests();
      server.use(http.get(apiUrl('/features'), () => apiError(500, 'Database unavailable')));

      expect(await getFeatures()).toEqual(ALL_OFF);
      expect(requests).toEqual(['GET /features']);
    });

    it('when the backend is unreachable', async () => {
      setTestSession(testSession());
      server.use(http.get(apiUrl('/features'), () => HttpResponse.error()));

      expect(await getFeatures()).toEqual(ALL_OFF);
    });

    it('when the backend does not answer within 5 seconds', async () => {
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
      setTestSession(testSession());
      server.use(
        http.get(apiUrl('/features'), async () => {
          await delay('infinite');
          return HttpResponse.json({ projects: true, tasks: true });
        }),
      );

      const flags = getFeatures();
      await vi.advanceTimersByTimeAsync(5_000);

      expect(await flags).toEqual(ALL_OFF);
    });

    it('when the answer is not a flags object', async () => {
      setTestSession(testSession());
      server.use(http.get(apiUrl('/features'), () => HttpResponse.text('<html>Bad gateway</html>')));
      expect(await getFeatures()).toEqual(ALL_OFF);

      server.use(http.get(apiUrl('/features'), () => HttpResponse.json({ projects: 'yes', tasks: 1 })));
      expect(await getFeatures()).toEqual(ALL_OFF);
    });

    it('when the backend rejects the token (401), without redirecting', async () => {
      // The API client redirects to / on a 401; from the (main) layout that would loop
      // (/ sends signed-in users back to /dashboard), so getFeatures must not throw it.
      setTestSession(testSession());
      server.use(http.get(apiUrl('/features'), () => apiError(401, 'Invalid token')));

      await expect(getFeatures()).resolves.toEqual(ALL_OFF);
    });

    it('when signed out, without calling the backend or redirecting', async () => {
      const requests = recordRequests();

      await expect(getFeatures()).resolves.toEqual(ALL_OFF);
      expect(requests).toEqual([]);
    });
  });
});

describe('requireFeature', () => {
  it('renders not-found (404) when the feature is off', async () => {
    setTestSession(testSession());
    server.use(featuresHandler({ projects: false, tasks: true }));

    expect(await accessFallbackStatus(requireFeature('projects'))).toBe(404);
  });

  it('lets the route render when the feature is on', async () => {
    setTestSession(testSession());
    server.use(featuresHandler({ projects: false, tasks: true }));

    expect(await accessFallbackStatus(requireFeature('tasks'))).toBeNull();
  });

  it('renders not-found when the flags could not be read', async () => {
    setTestSession(testSession());
    server.use(http.get(apiUrl('/features'), () => apiError(500, 'Database unavailable')));

    expect(await accessFallbackStatus(requireFeature('tasks'))).toBe(404);
  });
});
