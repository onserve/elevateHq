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

export type SpendingRow = Schema<'SpendingRow'>;
export type LoanCards = Schema<'LoanCards'>;
export type LoanCard = Schema<'LoanCard'>;
export type FinanceLine = Schema<'FinanceListItem'>;

export async function getLoanCards(month?: string): Promise<LoanCards> {
  const response = await serverApi.get<ApiData<'getLoanCards'>>(`/finance/loans${query(month)}`);
  return response.data as LoanCards;
}

export interface LinePage {
  content: FinanceLine[];
  totalPages: number;
  totalElements: number;
}

/** Without a month or kind the backend lists income and spending, with those typed by hand. */
export async function getFinanceLines(filters: { month?: string; kind?: string; page: number }): Promise<LinePage> {
  const params = new URLSearchParams({ page: String(filters.page), size: '20', sort: 'txnDate,desc' });
  if (filters.month) params.set('month', filters.month);
  if (filters.kind) params.set('kind', filters.kind);
  const response = await serverApi.get<LinePage>(`/finance?${params}`);
  return response.data as LinePage;
}

export type MoneyMapData = Schema<'MoneyMap'>;
export type MoneyMapBand = Schema<'MoneyMapBand'>;

export async function getMoneyMap(month?: string): Promise<MoneyMapData> {
  const response = await serverApi.get<ApiData<'getMoneyMap'>>(`/finance/map${query(month)}`);
  return response.data as MoneyMapData;
}

export type NeedsYouItem = Schema<'NeedsYouItem'>;

export async function getNeedsYou(): Promise<NonNullable<ApiData<'getNeedsYou'>>> {
  const response = await serverApi.get<ApiData<'getNeedsYou'>>('/needs-you');
  return response.data as NonNullable<ApiData<'getNeedsYou'>>;
}
