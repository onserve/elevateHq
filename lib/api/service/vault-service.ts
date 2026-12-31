'use server';

import { revalidatePath } from 'next/cache';
import { ApiError, serverApi } from '@/lib/api/server-api-client';
import type { ApiData, RequestBody, Schema } from '@/lib/api/types';

export interface VaultProfile {
  id: string;
  profileName: string;
  addedAt: string;
  unlockedCount: number;
  senders: string[];
}

export interface LinkSenderRequest {
  senderEmail: string;
  /** Left out when no Gmail account is connected. */
  integrationId?: string;
}

export interface CreateVaultProfileRequest {
  profileName: string;
  password: string;
  senders?: LinkSenderRequest[];
}

function formatDate(iso?: string): string {
  if (!iso) return '';
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function toProfile(dto: Schema<'CredentialProfileDto'>): VaultProfile {
  return {
    id: dto.id ?? '',
    profileName: dto.label ?? '',
    addedAt: formatDate(dto.createdAt),
    unlockedCount: dto.documentsUnlockedCount ?? 0,
    senders: (dto.senders ?? []).map((sender) => sender.senderEmail ?? ''),
  };
}

export async function getVaultProfiles(): Promise<VaultProfile[]> {
  const response = await serverApi.get<ApiData<'getAllCredentials'>>('/vault?size=100&sort=createdAt,desc');
  return (response.data.content ?? []).map(toProfile);
}

export async function createVaultProfile(input: CreateVaultProfileRequest): Promise<VaultProfile> {
  // Senders are added one by one afterwards: only that call can record the Gmail integration.
  const body: RequestBody<'addVaultCredentials'> = { label: input.profileName, plainPassword: input.password };
  const response = await serverApi.post<string>('/vault', body);
  const id = response.data;
  revalidatePath('/settings');

  const senders = input.senders ?? [];
  for (const sender of senders) {
    await linkSenderToVaultProfile(id, sender);
  }

  return {
    id,
    profileName: input.profileName,
    addedAt: formatDate(new Date().toISOString()),
    unlockedCount: 0,
    senders: senders.map((sender) => sender.senderEmail),
  };
}

export async function linkSenderToVaultProfile(profileId: string, input: LinkSenderRequest): Promise<void> {
  const body: RequestBody<'addSenderToProfile'> = {
    senderEmail: input.senderEmail,
    integrationId: input.integrationId || undefined,
  };
  await serverApi.post(`/vault/${profileId}/senders`, body);
  revalidatePath('/settings');
}

export async function deleteVaultProfile(profileId: string): Promise<void> {
  await serverApi.delete(`/vault/${profileId}`);
  revalidatePath('/settings');
}

export type RenameVaultProfileResult = { ok: true; profile: VaultProfile } | { ok: false; message: string };

/** Returns a refusal instead of throwing: a thrown server action loses its message in production. */
export async function renameVaultProfile(profileId: string, label: string): Promise<RenameVaultProfileResult> {
  try {
    const body: RequestBody<'renameProfile'> = { label };
    const response = await serverApi.patch<Schema<'CredentialProfileDto'>>(`/vault/${profileId}`, body);
    revalidatePath('/settings');
    return { ok: true, profile: toProfile(response.data) };
  } catch (error) {
    if (error instanceof ApiError) return { ok: false, message: error.message };
    throw error;
  }
}
