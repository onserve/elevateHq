import { http } from 'msw/http';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { apiUrl } from '@/test/api';
import { apiError, apiOk } from '@/test/msw/responses';
import { server } from '@/test/msw/server';
import { setTestSession, testSession } from '@/test/session';
import {
  disconnectGoogle,
  getEmailSenders,
  getGoogleStatus,
  scanEmailSenders,
  updateEmailSender,
} from './integration-service';

vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));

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

  it('reads the saved and the scanned senders', async () => {
    const sender = { id: 's1', email: 'a@b.test', watched: false, needsPassword: false };
    server.use(
      http.get(apiUrl('/google/senders'), () => apiOk([sender])),
      http.post(apiUrl('/google/senders/scan'), () => apiOk([{ ...sender, pdfCount: 3 }])),
    );

    await expect(getEmailSenders()).resolves.toEqual([sender]);
    await expect(scanEmailSenders()).resolves.toEqual([{ ...sender, pdfCount: 3 }]);
  });

  it('passes on a failed scan instead of inventing senders', async () => {
    server.use(
      http.post(apiUrl('/google/senders/scan'), () => apiError(400, 'Connect Gmail first')),
    );

    await expect(scanEmailSenders()).rejects.toMatchObject({ status: 400 });
  });

  it('saves a sender and disconnects', async () => {
    server.use(
      http.put(apiUrl('/google/senders/s1'), () => apiOk({})),
      http.post(apiUrl('/google/disconnect'), () => apiOk('ok')),
    );
    const requests = recordRequests();

    await updateEmailSender('s1', { watched: true, documentType: 'BANK' });
    await disconnectGoogle();

    expect(await requests[0].json()).toEqual({ watched: true, documentType: 'BANK' });
    expect(new URL(requests[1].url).pathname).toBe('/api/v1/google/disconnect');
  });

  it("reports a change to someone else's sender", async () => {
    server.use(http.put(apiUrl('/google/senders/other'), () => apiError(404, 'Sender not found')));

    await expect(updateEmailSender('other', { watched: true })).rejects.toMatchObject({
      status: 404,
    });
  });
});
