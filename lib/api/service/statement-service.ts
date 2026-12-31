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

export type StatementQuestion = Schema<'QuestionResponse'>;
export type LineCategory = Schema<'CategoryResponse'>;
export type LinePartOf = Schema<'PartOfResponse'>;
/** What to change on a line; what is left out stays as it is. */
export type LineChange = Pick<Schema<'ChangeLinesRequest'>, 'kind' | 'category' | 'partOf'>;
export type QuestionAnswer = Schema<'AnswerQuestionRequest'>;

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

export type MoveResult = { ok: true; changed: number; skipped: number } | { ok: false; status: number; message?: string };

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
  let skipped = 0;
  try {
    for (const batch of batches) {
      // No retries: a second attempt after a slow first one would report the wrong count.
      const response = await serverApi.post<Schema<'LinesChangedResponse'>>(
        `${path(id)}/lines/${to}`,
        { selection: batch },
        { retries: 0 },
      );
      changed += response.data.changed ?? 0;
      skipped += response.data.skipped ?? 0;
    }
    return { ok: true, changed, skipped };
  } catch (error) {
    if (error instanceof ApiError) {
      return { ok: false, status: error.status, message: error.status === 0 ? undefined : error.message };
    }
    throw error;
  }
}

/** Null when there is no such line on a statement of this user. */
export async function getStatementLine(id: string, lineId: string): Promise<StatementLine | null> {
  try {
    const response = await serverApi.get<StatementLine>(`${path(id)}/lines/${encodeURIComponent(lineId)}`);
    return response.data;
  } catch (error) {
    if (error instanceof ApiError && [400, 403, 404].includes(error.status)) return null;
    throw error;
  }
}

export async function getCategories(): Promise<LineCategory[]> {
  return (await serverApi.get<LineCategory[]>('/categories')).data;
}

export async function getPartOfOptions(): Promise<LinePartOf[]> {
  return (await serverApi.get<LinePartOf[]>('/part-of-options')).data;
}

/** A rule the backend learnt from a change. */
export type LearntRule = Schema<'LearntRule'>;

export type WriteResult = { ok: true; rules: LearntRule[] } | { ok: false; status: number; message?: string };

/** Refusals are returned, not thrown: a server action loses the message of an error. */
async function write(call: () => Promise<LearntRule[] | void>): Promise<WriteResult> {
  try {
    return { ok: true, rules: (await call()) || [] };
  } catch (error) {
    if (error instanceof ApiError) {
      return { ok: false, status: error.status, message: error.status === 0 ? undefined : error.message };
    }
    throw error;
  }
}

export async function changeLine(id: string, lineId: string, change: LineChange): Promise<WriteResult> {
  return write(async () => {
    const response = await serverApi.patch<Schema<'LinesChangedResponse'>>(
      `${path(id)}/lines`,
      { selection: { lineIds: [lineId] }, ...change },
      { retries: 0 },
    );
    return response.data?.rules;
  });
}

/** Confirms a line read with low confidence; with an amount, corrects it first. */
export async function checkLine(id: string, lineId: string, amount?: number): Promise<WriteResult> {
  return write(async () => {
    await serverApi.post(`${path(id)}/lines/${encodeURIComponent(lineId)}/check`, { amount }, { retries: 0 });
  });
}

const question = (id: string) => `/questions/${encodeURIComponent(id)}`;

/** An answer may make a rule, which the user is told about. */
function answered(path: string, body: unknown): Promise<WriteResult> {
  return write(async () => {
    const response = await serverApi.post<Schema<'QuestionAnsweredResponse'>>(path, body, { retries: 0 });
    const rule = response.data?.rule;
    return rule ? [rule] : [];
  });
}

export async function answerMemberQuestion(questionId: string, member: boolean): Promise<WriteResult> {
  const body: Schema<'AnswerMemberRequest'> = { member };
  return answered(`${question(questionId)}/answer-member`, body);
}

export async function answerQuestion(questionId: string, answer: QuestionAnswer): Promise<WriteResult> {
  return answered(`${question(questionId)}/answer`, answer);
}

export async function closeQuestion(questionId: string, how: 'dismiss' | 'undo'): Promise<WriteResult> {
  return write(async () => {
    await serverApi.post(`${question(questionId)}/${how}`, {}, { retries: 0 });
  });
}

/** Changes the imported lines a rule matches; 409 when their number is no longer `importedLines`. */
export async function applyRule(ruleId: string, importedLines: number): Promise<WriteResult> {
  return write(async () => {
    await serverApi.post(`/rules/${encodeURIComponent(ruleId)}/apply`, { importedLines }, { retries: 0 });
  });
}
