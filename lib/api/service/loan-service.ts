'use server';

import { serverApi } from '@/lib/api/server-api-client';
import type { Schema } from '@/lib/api/types';

export type Loan = Schema<'Loan'>;

export async function getLoan(id: string): Promise<Loan> {
  const response = await serverApi.get<Loan>(`/loans/${encodeURIComponent(id)}`);
  return response.data;
}
