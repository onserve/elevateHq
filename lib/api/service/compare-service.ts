'use server';

import { ApiError, serverApi } from '@/lib/api/server-api-client';
import type { ApiData, Schema } from '@/lib/api/types';

export type Comparison = Schema<'AccountComparison'>;
export type ComparisonResult = { ok: true; data: Comparison } | { ok: false; status: number; message?: string };

/** Refusals are returned, not thrown. Without a month the backend picks one. */
export async function compareAccounts(accountIds: string[], month?: string): Promise<ComparisonResult> {
  const query = new URLSearchParams(accountIds.map((id) => ['accountIds', id]));
  if (month) query.set('month', month);
  try {
    const response = await serverApi.get<ApiData<'compareAccounts'>>(`/finance/compare?${query}`);
    return { ok: true, data: response.data as Comparison };
  } catch (error) {
    if (error instanceof ApiError) {
      return { ok: false, status: error.status, message: error.status === 0 ? undefined : error.message };
    }
    throw error;
  }
}
