'use server';

import { ApiError, serverApi } from '@/lib/api/server-api-client';
import type { ApiData, Schema } from '@/lib/api/types';

export type Account = Schema<'AccountResponse'>;
export type Statement = Schema<'StatementResponse'>;
export type RegistryDocument = Schema<'DocumentRegistryResponse'>;

export async function getAccounts(): Promise<ApiData<'getAccounts'>> {
  const response = await serverApi.get<ApiData<'getAccounts'>>('/accounts');
  return response.data;
}

export async function getOtherDocuments(page: number, size: number): Promise<ApiData<'getAllDocuments'>> {
  const query = new URLSearchParams({
    documentClass: 'OTHER',
    page: String(page),
    size: String(size),
    sort: 'createdAt,desc',
  });
  const response = await serverApi.get<ApiData<'getAllDocuments'>>(`/documents?${query}`);
  return response.data;
}

/** Returned, not thrown: a server action's thrown error loses its `code` and message. */
// No `message` when the backend could not be reached: the screen then uses its own words.
export type ActionResult = { ok: true } | { ok: false; code?: string; message?: string };

async function attempt(request: () => Promise<unknown>): Promise<ActionResult> {
  try {
    await request();
    return { ok: true };
  } catch (error) {
    if (error instanceof ApiError) {
      return { ok: false, code: error.code, message: error.status === 0 ? undefined : error.message };
    }
    throw error;
  }
}

// No retries: a second attempt after a slow first one would be refused.
const ONCE = { retries: 0 };

export async function renameAccount(id: string, displayName: string) {
  const body: Schema<'RenameAccountRequest'> = { displayName };
  return attempt(() => serverApi.patch(`/accounts/${encodeURIComponent(id)}`, body, ONCE));
}

export async function reprocessDocument(id: string) {
  return attempt(() => serverApi.post(`/documents/${encodeURIComponent(id)}/reprocess`, undefined, ONCE));
}

export async function deleteDocument(id: string) {
  return attempt(() => serverApi.delete(`/documents/${encodeURIComponent(id)}`, ONCE));
}

export async function unlockDocument(id: string, body: Schema<'UnlockDocumentRequest'>) {
  return attempt(() => serverApi.post(`/documents/${encodeURIComponent(id)}/unlock`, body, ONCE));
}
