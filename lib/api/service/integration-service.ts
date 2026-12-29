'use server';

import { serverApi } from '@/lib/api/server-api-client';
import { revalidatePath } from 'next/cache';
import type { ApiData, Schema } from '@/lib/api/types';

export interface DiscoveredSender {
  senderEmail: string;
  senderName: string;
  pdfCount: number;
  latestSubject: string;
}

export interface DiscoveryResponse {
  integrationId: string;
  senders: DiscoveredSender[];
}

export interface SyncSenderRequest {
  senderEmail: string;
}

export type GoogleStatus = Schema<'IntegrationStatusDto'>;

function formatSenderName(email: string): string {
  const lower = email.toLowerCase();
  if (lower.includes('equity')) return 'Equity Bank Customer Care';
  if (lower.includes('safaricom') || lower.includes('m-pesa')) return 'Safaricom M-PESA';
  if (lower.includes('dtb')) return 'DTB Africa';
  if (lower.includes('myworkpay')) return 'MyWorkPay';
  if (lower.includes('contabo')) return 'Contabo';
  if (lower.includes('jetbrains')) return 'JetBrains';

  const [localPart, domain] = email.split('@');
  if (domain && !['gmail.com', 'yahoo.com', 'outlook.com', 'hotmail.com'].includes(domain.toLowerCase())) {
    const brand = domain.split('.')[0];
    return brand.charAt(0).toUpperCase() + brand.slice(1);
  }
  return email;
}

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
  revalidatePath('/settings');
}

export async function getDiscoveredSenders(integrationId: string): Promise<DiscoveryResponse> {
  const response = await serverApi.get<ApiData<'discoverSenders'>>('/google/discover-senders?size=100');

  const senders: DiscoveredSender[] = (response.data.content ?? []).map(({ email = '', count = 0 }) => ({
    senderEmail: email,
    senderName: formatSenderName(email),
    pdfCount: count,
    latestSubject: 'Financial PDF Statement',
  }));

  return { integrationId, senders };
}

export async function syncSender(integrationId: string, senderEmail: string): Promise<void> {
  await serverApi.post(`/google/${integrationId}/sync-sender`, { senderEmail });
  revalidatePath('/settings');
}
