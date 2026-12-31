'use server';

import { ApiError, serverApi } from '@/lib/api/server-api-client';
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

export async function getIncomeSources() {
  return list<IncomeSource>('/income-sources');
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

export async function addCategory(body: Schema<'AddCategoryRequest'>) {
  return attempt(() => serverApi.post('/categories', body, ONCE));
}

export async function addIncomeSource(body: IncomeSourceRequest) {
  return attempt(() => serverApi.post('/income-sources', body, ONCE));
}

/** Imported lines change only when their number is given, once the user has confirmed it. */
export async function deleteRule(id: string, importedLines: number) {
  const query = importedLines > 0 ? `?importedLines=${importedLines}` : '';
  return attempt(() => serverApi.delete(`/rules/${encodeURIComponent(id)}${query}`, ONCE));
}
