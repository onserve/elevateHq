'use server';

import { ApiError, serverApi } from '@/lib/api/server-api-client';
import type { Schema } from '@/lib/api/types';

/** `importedLinesToChange` is the number POST /groups/{id}/apply checks. */
export type Group = Schema<'Group'>;
export type GroupRequest = Schema<'GroupRequest'>;
export type GroupChanged = Schema<'GroupChanged'>;

export async function getGroups(): Promise<Group[]> {
  const response = await serverApi.get<Group[]>('/groups');
  return response.data ?? [];
}

export type GroupFigures = Schema<'GroupFigures'>;
export type GroupCards = Schema<'GroupCards'>;

/** `month` is "2026-11". Left out, the backend picks the month shown first (ADR 0012). */
export async function getGroupFigures(month?: string): Promise<GroupCards> {
  const query = month ? `?month=${encodeURIComponent(month)}` : '';
  const response = await serverApi.get<GroupCards>(`/groups/figures${query}`);
  return response.data ?? { month: month ?? '', groups: [] };
}

/** "Request validation failed" says nothing: the fields say what is wrong. */
function refusal(error: ApiError) {
  const fields = (error.details as Schema<'ApiError'> | undefined)?.fieldErrors ?? [];
  if (!fields.length) return error.message;
  return fields.map((f) => `${f.field}: ${f.message}`).join('; ');
}

/** Returned, not thrown: a server action's thrown error loses its message. */
export type GroupResult<T> = { ok: true; data: T } | { ok: false; status: number; message?: string };

async function attempt<T>(request: () => Promise<{ data?: T }>): Promise<GroupResult<T>> {
  try {
    const response = await request();
    return { ok: true, data: response.data as T };
  } catch (error) {
    if (error instanceof ApiError) {
      // No message when the backend could not be reached: the screen uses its own words.
      return { ok: false, status: error.status, message: error.status === 0 ? undefined : refusal(error) };
    }
    throw error;
  }
}

// No retries: a second attempt after a slow first one would add the group twice.
const ONCE = { retries: 0 };
const path = (id: string) => `/groups/${encodeURIComponent(id)}`;

export async function getGroup(id: string): Promise<Group> {
  const response = await serverApi.get<Group>(path(id));
  return response.data;
}

export async function getGroupFiguresFor(id: string, month: string): Promise<Schema<'GroupFigures'>> {
  const response = await serverApi.get<Schema<'GroupFigures'>>(`${path(id)}/figures?month=${encodeURIComponent(month)}`);
  return response.data;
}

export async function createGroup(body: GroupRequest) {
  return attempt(() => serverApi.post<GroupChanged>('/groups', body, ONCE));
}

export async function updateGroup(id: string, body: GroupRequest) {
  return attempt(() => serverApi.put<GroupChanged>(path(id), body, ONCE));
}

/** Changes the imported lines too, once the user has confirmed how many. */
export async function applyGroup(id: string, importedLines: number) {
  const body: Schema<'ApplyRuleRequest'> = { importedLines };
  return attempt(() => serverApi.post<GroupChanged>(`${path(id)}/apply`, body, ONCE));
}

export async function deleteGroup(id: string, importedLines: number) {
  const query = importedLines > 0 ? `?importedLines=${importedLines}` : '';
  return attempt<void>(() => serverApi.delete(`${path(id)}${query}`, ONCE));
}
