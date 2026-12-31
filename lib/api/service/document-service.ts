'use server';

import { serverApi, ApiError, PaginatedResponse } from '@/lib/api/server-api-client';
import type { Schema } from '@/lib/api/types';
import { revalidatePath } from 'next/cache';

export interface ExtractedTransaction {
  id: string;
  txnDate: string;
  amount: number;
  direction: 'CREDIT' | 'DEBIT';
  description: string;
  selectedForFinance: string | null;
  parsingStatus: string;
  createdAt: string;
  category?: string | null;
  projectId?: string | null;
  goalId?: string | null;
}

export interface SelectedTransaction {
  extractedTransactionId: string;
  goalId: string | null;
  projectId: string | null;
  category: string | null;
}

export interface SelectTransactionsRequest {
  selectedTransactions: SelectedTransaction[];
}

export interface UnselectTransactionsRequest {
  extractedTransactionIds: string[];
}

export interface DocumentRecord {
  id: string;
  filename: string;
  uploadedDate: string;
  status: 'PROCESSING' | 'ARCHIVED' | 'FAILED' | 'UPLOADED' | 'COMPLETED';
  extractedTransactions: number;
  selectedTransactions: number;
  source: string;
  confidenceScore: number;
  processingProgress?: number;
}


/**
 * A refused upload is returned, not thrown: an error thrown by a server action reaches the
 * browser without its `code` (and, in production, without its message).
 */
export type UploadResult =
  | { ok: true; document: Schema<'DocumentUploadResponse'> }
  | { ok: false; status: number; code?: string; message: string };

export async function uploadDocument(formData: FormData): Promise<UploadResult> {
  try {
    const response = await serverApi.post<Schema<'DocumentUploadResponse'>>('/documents/upload', formData, {
      // A retry would store a 30MB statement twice if the first attempt was only slow.
      retries: 0,
      timeout: 120_000,
    });
    revalidatePath('/statements');
    return { ok: true, document: response.data };
  } catch (error) {
    if (error instanceof ApiError) {
      return { ok: false, status: error.status, code: error.code, message: error.message };
    }
    throw error;
  }
}

export async function getRecentDocuments(params?: { page?: number; size?: number }): Promise<PaginatedResponse<DocumentRecord>> {
  const queryParams = new URLSearchParams();
  if (params?.page !== undefined) queryParams.append('page', params.page.toString());
  if (params?.size !== undefined) queryParams.append('size', params.size.toString());

  const queryString = queryParams.toString() ? `?${queryParams.toString()}` : '';
  const response = await serverApi.get<any>(`/documents${queryString}`);
  return response.data?.data || response.data;
}

export async function getDocumentDetails(id: string): Promise<DocumentRecord> {
  const response = await serverApi.get<any>(`/documents/${id}`);
  return response.data?.data || response.data;
}

export async function getExtractedTransactions(
  documentId: string,
  params?: { page?: number; size?: number; selected?: boolean }
): Promise<PaginatedResponse<ExtractedTransaction>> {
  const queryParams = new URLSearchParams();
  if (params?.page !== undefined) queryParams.append('page', params.page.toString());
  if (params?.size !== undefined) queryParams.append('size', params.size.toString());
  if (params?.selected !== undefined) queryParams.append('selected', params.selected.toString());

  const queryString = queryParams.toString() ? `?${queryParams.toString()}` : '';
  const response = await serverApi.get<any>(`/documents/${documentId}/transactions${queryString}`);
  return response.data?.data || response.data;
}

export async function submitSelectedTransactions(
  documentId: string,
  request: SelectTransactionsRequest,
): Promise<Schema<'TransactionSelectionResponse'>> {
  const response = await serverApi.post<any>('/documents/transactions/select', request);
  revalidatePath('/statements');
  revalidatePath(`/statements/${documentId}`);
  revalidatePath('/finance');
  return response.data?.data || response.data;
}

export async function unselectTransactions(documentId: string, request: UnselectTransactionsRequest): Promise<void> {
  const response = await serverApi.delete<any>('/documents/transactions/unselect', { data: request });
  revalidatePath('/statements');
  revalidatePath(`/statements/${documentId}`);
  revalidatePath('/finance');
  return response.data?.data || response.data;
}
