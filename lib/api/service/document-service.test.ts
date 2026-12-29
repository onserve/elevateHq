// @vitest-environment node
import { http, HttpResponse } from 'msw/http';
import { beforeEach, describe, expect, it } from 'vitest';
import { apiUrl } from '@/test/api';
import { apiOk } from '@/test/msw/responses';
import { server } from '@/test/msw/server';
import { setTestSession, testSession } from '@/test/session';
import { uploadDocument } from './document-service';

function upload() {
  const form = new FormData();
  form.append('file', new File(['%PDF'], 'statement.pdf', { type: 'application/pdf' }));
  form.append('source', 'MPESA');
  return uploadDocument(form);
}

describe('uploadDocument', () => {
  beforeEach(() => setTestSession(testSession()));

  it('posts the file and returns the new document', async () => {
    server.use(
      http.post(apiUrl('/documents/upload'), async ({ request }) => {
        const form = await request.formData();
        return apiOk({ documentId: 'd1', filename: (form.get('file') as File).name });
      }),
    );

    await expect(upload()).resolves.toEqual({
      ok: true,
      document: { documentId: 'd1', filename: 'statement.pdf' },
    });
  });

  it("returns the backend's error code instead of throwing", async () => {
    server.use(
      http.post(apiUrl('/documents/upload'), () =>
        HttpResponse.json({ message: 'Locked', code: 'PDF_PASSWORD_REQUIRED' }, { status: 400 }),
      ),
    );

    await expect(upload()).resolves.toEqual({
      ok: false,
      status: 400,
      code: 'PDF_PASSWORD_REQUIRED',
      message: 'Locked',
    });
  });
});
