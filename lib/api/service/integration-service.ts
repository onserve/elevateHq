'use server';

import { serverApi } from '@/lib/api/server-api-client';
import { revalidatePath } from 'next/cache';
import type { ApiData, RequestBody, Schema } from '@/lib/api/types';

export type GoogleStatus = Schema<'IntegrationStatusDto'>;
export type EmailSender = Schema<'EmailSenderDto'>;
export type SenderDocumentType = NonNullable<EmailSender['documentType']>;
export type SenderUpdate = RequestBody<'updateEmailSender'>;

export async function getGoogleAuthorizeUrl(): Promise<string> {
  const response = await serverApi.get<string>('/google/authorize');
  return response.data;
}

export async function getGoogleStatus(): Promise<GoogleStatus> {
  const response = await serverApi.get<GoogleStatus>('/google/status');
  return response.data;
}

export async function confirmGoogleCallback(code: string, state: string): Promise<void> {
  await serverApi.get(`/google/callback?code=${encodeURIComponent(code)}&state=${encodeURIComponent(state)}`);
  revalidatePath('/settings/email');
}

export async function disconnectGoogle(): Promise<void> {
  await serverApi.post('/google/disconnect');
  revalidatePath('/settings/email');
}

/** The senders saved so far, without PDF counts. */
export async function getEmailSenders(): Promise<EmailSender[]> {
  const response = await serverApi.get<ApiData<'listEmailSenders'>>('/google/senders');
  return response.data ?? [];
}

/** Looks through the mailbox again; the senders it returns carry `pdfCount`. */
export async function scanEmailSenders(): Promise<EmailSender[]> {
  // Reading the mailbox is slow, and a second scan while the first runs helps nobody.
  const response = await serverApi.post<ApiData<'scanEmailSenders'>>('/google/senders/scan', undefined, {
    timeout: 120_000,
    retries: 0,
  });
  return response.data ?? [];
}

export async function updateEmailSender(id: string, update: SenderUpdate): Promise<void> {
  await serverApi.put(`/google/senders/${id}`, update);
}
