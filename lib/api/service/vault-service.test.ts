import { http } from 'msw/http';
import { beforeEach, describe, expect, it } from 'vitest';
import { apiUrl } from '@/test/api';
import { apiError, apiOk } from '@/test/msw/responses';
import { server } from '@/test/msw/server';
import { setTestSession, testSession } from '@/test/session';
import {
  createVaultProfile,
  deleteVaultProfile,
  getVaultProfiles,
  linkSenderToVaultProfile,
} from './vault-service';

/** Copies of the requests sent from now on, so their bodies can be read. */
function recordRequests(): Request[] {
  const requests: Request[] = [];
  server.events.on('request:start', ({ request }) => {
    requests.push(request.clone());
  });
  return requests;
}

describe('vault-service', () => {
  beforeEach(() => setTestSession(testSession()));

  it('reads the profiles from the page the backend returns', async () => {
    server.use(
      http.get(apiUrl('/vault'), () =>
        apiOk({
          content: [
            {
              id: 'p1',
              label: 'Equity',
              createdAt: '2026-03-15T10:00:00Z',
              documentsUnlockedCount: 4,
              senders: [{ id: 's1', senderEmail: 'statements@equity.test' }],
            },
          ],
        }),
      ),
    );

    await expect(getVaultProfiles()).resolves.toEqual([
      {
        id: 'p1',
        profileName: 'Equity',
        addedAt: 'Mar 15, 2026',
        unlockedCount: 4,
        senders: ['statements@equity.test'],
      },
    ]);
  });

  it('passes on a failed read instead of inventing profiles', async () => {
    server.use(http.get(apiUrl('/vault'), () => apiError(404, 'Not found')));

    await expect(getVaultProfiles()).rejects.toMatchObject({ status: 404 });
  });

  it('creates the profile, then adds each sender with its integration', async () => {
    server.use(
      http.post(apiUrl('/vault'), () => apiOk('p1')),
      http.post(apiUrl('/vault/p1/senders'), () => apiOk({ id: 's1' })),
    );
    const requests = recordRequests();
    const sender = { senderEmail: 'statements@equity.test', integrationId: 'g1' };

    await expect(
      createVaultProfile({ profileName: 'Equity', password: 'secret', senders: [sender] }),
    ).resolves.toMatchObject({ id: 'p1', senders: [sender.senderEmail] });

    expect(await requests[0].json()).toEqual({ label: 'Equity', plainPassword: 'secret' });
    expect(await requests[1].json()).toEqual(sender);
  });

  it('reports a duplicate label', async () => {
    server.use(http.post(apiUrl('/vault'), () => apiError(400, 'Label already exists')));

    await expect(createVaultProfile({ profileName: 'Equity', password: 'x' })).rejects.toMatchObject({
      status: 400,
      message: 'Label already exists',
    });
  });

  it('leaves out an empty integration id when linking a sender', async () => {
    server.use(http.post(apiUrl('/vault/p1/senders'), () => apiOk({ id: 's1' })));
    const requests = recordRequests();

    await linkSenderToVaultProfile('p1', { senderEmail: 'a@b.test', integrationId: '' });

    expect(await requests[0].json()).toEqual({ senderEmail: 'a@b.test' });
  });

  it("deletes by id, and reports a profile that isn't the user's", async () => {
    server.use(
      http.delete(apiUrl('/vault/p1'), () => apiOk(null)),
      http.delete(apiUrl('/vault/other'), () => apiError(404, 'Profile not found')),
    );

    await expect(deleteVaultProfile('p1')).resolves.toBeUndefined();
    await expect(deleteVaultProfile('other')).rejects.toMatchObject({ status: 404 });
  });
});
