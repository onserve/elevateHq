import { http } from 'msw/http';
import { beforeEach, describe, expect, it } from 'vitest';
import { apiUrl } from '@/test/api';
import { apiError, apiOk } from '@/test/msw/responses';
import { server } from '@/test/msw/server';
import { setTestSession, testSession } from '@/test/session';
import { getDiscoveredSenders, getGoogleStatus, syncSender } from './integration-service';

/** Copies of the requests sent from now on, so their bodies can be read. */
function recordRequests(): Request[] {
  const requests: Request[] = [];
  server.events.on('request:start', ({ request }) => {
    requests.push(request.clone());
  });
  return requests;
}

describe('integration-service', () => {
  beforeEach(() => setTestSession(testSession()));

  it('returns the Gmail status with its integration id and email', async () => {
    const status = { id: 'g1', status: 'ACTIVE', email: 'me@gmail.test' };
    server.use(http.get(apiUrl('/google/status'), () => apiOk(status)));

    await expect(getGoogleStatus()).resolves.toEqual(status);
  });

  it('reads discovered senders from the page the backend returns', async () => {
    server.use(
      http.get(apiUrl('/google/discover-senders'), () =>
        apiOk({ content: [{ email: 'statements@equitybank.test', count: 3 }] }),
      ),
    );

    const { senders } = await getDiscoveredSenders('g1');

    expect(senders).toMatchObject([{ senderEmail: 'statements@equitybank.test', pdfCount: 3 }]);
  });

  it('passes on a failed discovery instead of inventing senders', async () => {
    server.use(http.get(apiUrl('/google/discover-senders'), () => apiError(400, 'Not connected')));

    await expect(getDiscoveredSenders('g1')).rejects.toMatchObject({ status: 400 });
  });

  it('syncs a sender on /google/{id}/sync-sender', async () => {
    server.use(http.post(apiUrl('/google/g1/sync-sender'), () => apiOk('queued')));
    const requests = recordRequests();

    await syncSender('g1', 'a@b.test');

    expect(await requests[0].json()).toEqual({ senderEmail: 'a@b.test' });
  });

  it("reports a sync on someone else's integration", async () => {
    server.use(http.post(apiUrl('/google/other/sync-sender'), () => apiError(404, 'Integration not found')));

    await expect(syncSender('other', 'a@b.test')).rejects.toMatchObject({ status: 404 });
  });
});
