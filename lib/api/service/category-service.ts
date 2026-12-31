'use server';

import { ApiError, serverApi, type PaginatedResponse } from '@/lib/api/server-api-client';
import type { Schema } from '@/lib/api/types';

export type Category = Schema<'CategoryResponse'>;
export type IncomeSource = Schema<'IncomeSource'>;
export type IncomeSourceRequest = Schema<'IncomeSourceRequest'>;
export type Rule = Schema<'RuleResponse'>;

async function list<T>(path: string): Promise<T[]> {
  const response = await serverApi.get<T[]>(path);
  return response.data ?? [];
}

export async function getCategories() {
  return list<Category>('/categories');
}

/**
 * The month figures are shown for (ADR 0012): the latest month that has ended and has
 * imported lines, else the latest with any. GET /finance has no date filter, so this
 * reads the newest lines until it passes the current month.
 */
async function shownMonth(): Promise<string | undefined> {
  const current = new Date().toISOString().slice(0, 7);
  let latest: string | undefined;
  for (let page = 0; ; page++) {
    const { data } = await serverApi.get<PaginatedResponse<{ date: string }>>(
      `/finance?sort=txnDate,desc&size=200&page=${page}`,
    );
    const months = (data?.content ?? []).map((line) => line.date.slice(0, 7));
    latest ??= months[0];
    const ended = months.find((month) => month < current);
    if (ended) return ended;
    if (!months.length || data.last) return latest;
  }
}

/** `month` is YYYY-MM, or undefined when there are no lines yet. */
export async function getIncomeSources() {
  const month = await shownMonth();
  const sources = await list<IncomeSource>(month ? `/income-sources?month=${month}` : '/income-sources');
  return { month, sources };
}

export async function getRules() {
  return list<Rule>('/rules');
}

/** Returned, not thrown: a server action's thrown error loses its message. */
export type ActionResult = { ok: true } | { ok: false; status: number; message?: string };

async function attempt(request: () => Promise<unknown>): Promise<ActionResult> {
  try {
    await request();
    return { ok: true };
  } catch (error) {
    if (!(error instanceof ApiError)) throw error;
    const fields = (error.details as Schema<'ApiError'> | undefined)?.fieldErrors ?? [];
    const message = fields.length ? fields.map((f) => `${f.field}: ${f.message}`).join('; ') : error.message;
    // No message when the backend could not be reached: the screen uses its own words.
    return { ok: false, status: error.status, message: error.status === 0 ? undefined : message };
  }
}

// No retries: a second attempt after a slow first one would add it twice.
const ONCE = { retries: 0 };

/** A name the user already has answers 200 with that category, so its id comes back. */
export async function addCategory(body: Schema<'AddCategoryRequest'>) {
  let id: string | undefined;
  const result = await attempt(async () => {
    id = (await serverApi.post<Category>('/categories', body, ONCE)).data?.id;
  });
  return result.ok ? { ...result, id } : result;
}

export async function addIncomeSource(body: IncomeSourceRequest) {
  return attempt(() => serverApi.post('/income-sources', body, ONCE));
}

/** Imported lines change only when their number is given, once the user has confirmed it. */
export async function deleteRule(id: string, importedLines: number) {
  const query = importedLines > 0 ? `?importedLines=${importedLines}` : '';
  return attempt(() => serverApi.delete(`/rules/${encodeURIComponent(id)}${query}`, ONCE));
}
