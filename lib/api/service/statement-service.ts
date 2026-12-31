'use server';

import { ApiError, serverApi } from '@/lib/api/server-api-client';
import type { Schema } from '@/lib/api/types';

export type StatementReview = Schema<'StatementReviewResponse'>;
export type StatementLine = Schema<'StatementLineResponse'>;
export type LinesPage = Schema<'PaginatedResponseStatementLineResponse'>;
export type LineSelection = Schema<'LineSelection'>;
export type LineState = NonNullable<Schema<'LineFilter'>['state']>;
export type LineKind = NonNullable<Schema<'LineFilter'>['kind']>;
export type LineDirection = NonNullable<Schema<'LineFilter'>['direction']>;

export interface LinesQuery {
  state: LineState;
  kind?: LineKind;
  direction?: LineDirection;
  page: number;
  size: number;
}

const path = (id: string) => `/statements/${encodeURIComponent(id)}`;

/** Null when there is no such statement for this user. */
export async function getStatementReview(id: string): Promise<StatementReview | null> {
  try {
    const response = await serverApi.get<StatementReview>(path(id));
    return response.data;
  } catch (error) {
    // A malformed id is a 400: there is no such statement either way.
    if (error instanceof ApiError && [400, 403, 404].includes(error.status)) return null;
    throw error;
  }
}

export async function getStatementLines(id: string, query: LinesQuery): Promise<LinesPage> {
  const params = new URLSearchParams({
    state: query.state,
    page: String(query.page),
    size: String(query.size),
  });
  if (query.kind) params.set('kind', query.kind);
  if (query.direction) params.set('direction', query.direction);
  const response = await serverApi.get<LinesPage>(`${path(id)}/lines?${params}`);
  return response.data;
}

export type MoveResult = { ok: true; changed: number } | { ok: false; status: number; message?: string };

/** Imports the selected lines, or moves them back to review. Refusals are returned, not thrown. */
export async function moveLines(
  id: string,
  to: 'import' | 'undo-import',
  selection: LineSelection,
): Promise<MoveResult> {
  // The backend takes at most 1000 ids in one call.
  const ids = selection.lineIds;
  const batches: LineSelection[] = ids
    ? Array.from({ length: Math.ceil(ids.length / 1000) }, (_, i) => ({ lineIds: ids.slice(i * 1000, (i + 1) * 1000) }))
    : [selection];
  let changed = 0;
  try {
    for (const batch of batches) {
      // No retries: a second attempt after a slow first one would report the wrong count.
      const response = await serverApi.post<Schema<'LinesChangedResponse'>>(
        `${path(id)}/lines/${to}`,
        { selection: batch },
        { retries: 0 },
      );
      changed += response.data.changed ?? 0;
    }
    return { ok: true, changed };
  } catch (error) {
    if (error instanceof ApiError) {
      return { ok: false, status: error.status, message: error.status === 0 ? undefined : error.message };
    }
    throw error;
  }
}
