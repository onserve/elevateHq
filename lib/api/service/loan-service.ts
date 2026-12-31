'use server';

import { attempt } from '@/lib/api/action-result';
import { serverApi } from '@/lib/api/server-api-client';
import type { Schema } from '@/lib/api/types';

export type Loan = Schema<'Loan'>;
export type LoanRequest = Schema<'LoanRequest'>;
export type LoanChanged = Schema<'LoanChanged'>;

// No retries: a second attempt after a slow first one would add the loan twice.
const ONCE = { retries: 0 };
const path = (id: string) => `/loans/${encodeURIComponent(id)}`;

export async function getLoans(): Promise<Loan[]> {
  const response = await serverApi.get<Loan[]>('/loans');
  return response.data ?? [];
}

export async function getLoan(id: string): Promise<Loan> {
  const response = await serverApi.get<Loan>(path(id));
  return response.data;
}

export async function createLoan(body: LoanRequest) {
  return attempt(() => serverApi.post<LoanChanged>('/loans', body, ONCE));
}

export async function updateLoan(id: string, body: LoanRequest) {
  return attempt(() => serverApi.put<LoanChanged>(path(id), body, ONCE));
}

/** Changes the imported lines too, once the user has confirmed how many. */
export async function applyLoan(id: string, importedLines: number) {
  const body: Schema<'ApplyRuleRequest'> = { importedLines };
  return attempt(() => serverApi.post<LoanChanged>(`${path(id)}/apply`, body, ONCE));
}

export async function deleteLoan(id: string, importedLines: number) {
  const query = importedLines > 0 ? `?importedLines=${importedLines}` : '';
  return attempt<void>(() => serverApi.delete(`${path(id)}${query}`, ONCE));
}
