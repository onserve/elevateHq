// Server only: read by the Finance page's Server Components.
import 'server-only';
import { serverApi } from '@/lib/api/server-api-client';
import type { ApiData, Schema } from '@/lib/api/types';

export type MonthSummary = Schema<'MonthSummary'>;
export type MonthTotals = Schema<'MonthTotals'>;
export type IncomeRow = Schema<'IncomeRow'>;

const query = (month?: string) => (month ? `?month=${encodeURIComponent(month)}` : '');

/** Without a month the backend picks the last finished one with imported lines. */
export async function getMonthSummary(month?: string): Promise<MonthSummary> {
  const response = await serverApi.get<ApiData<'getMonthSummary'>>(`/finance/summary${query(month)}`);
  return response.data as MonthSummary;
}

export async function getMonthBreakdown(month?: string): Promise<NonNullable<ApiData<'getMonthBreakdown'>>> {
  const response = await serverApi.get<ApiData<'getMonthBreakdown'>>(`/finance/breakdown${query(month)}`);
  return response.data as NonNullable<ApiData<'getMonthBreakdown'>>;
}
