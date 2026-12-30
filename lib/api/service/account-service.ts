'use server';

import { serverApi } from '@/lib/api/server-api-client';
import type { ApiData, Schema } from '@/lib/api/types';

export type Account = Schema<'AccountResponse'>;
export type Statement = Schema<'StatementResponse'>;
export type RegistryDocument = Schema<'DocumentRegistryResponse'>;

export async function getAccounts(): Promise<ApiData<'getAccounts'>> {
  const response = await serverApi.get<ApiData<'getAccounts'>>('/accounts');
  return response.data;
}

export async function getOtherDocuments(page: number, size: number): Promise<ApiData<'getAllDocuments'>> {
  const query = new URLSearchParams({
    documentClass: 'OTHER',
    page: String(page),
    size: String(size),
    sort: 'createdAt,desc',
  });
  const response = await serverApi.get<ApiData<'getAllDocuments'>>(`/documents?${query}`);
  return response.data;
}
