import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { ApiError } from '@/lib/api/server-api-client';
import { getErrorMessage } from '@/lib/hooks/use-api-error';
import {
  getVaultProfiles,
  createVaultProfile,
  deleteVaultProfile,
  renameVaultProfile,
  VaultProfile,
  CreateVaultProfileRequest,
} from '@/lib/api/service/vault-service';
import { toast } from 'sonner';

export function useVaultProfiles() {
  return useQuery({
    queryKey: ['vault-profiles'],
    queryFn: () => getVaultProfiles(),
    staleTime: 5 * 60 * 1000,
  });
}

export function useCreateVaultProfile() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: CreateVaultProfileRequest) => createVaultProfile(input),
    onSuccess: (newProfile) => {
      queryClient.invalidateQueries({ queryKey: ['vault-profiles'] });
      toast.success(`Vault key "${newProfile.profileName || 'Key'}" created.`);
    },
    onError: (error: ApiError) => {
      toast.error(getErrorMessage(error, 'Failed to create vault key.'));
    },
  });
}

export function useDeleteVaultProfile() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (profileId: string) => deleteVaultProfile(profileId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['vault-profiles'] });
      toast.success('Vault profile deleted.');
    },
    onError: (error: ApiError) => {
      toast.error(getErrorMessage(error, 'Failed to delete vault profile.'));
    },
  });
}

export function useRenameVaultProfile() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ profileId, label }: { profileId: string; label: string }) => {
      const result = await renameVaultProfile(profileId, label);
      if (!result.ok) throw new Error(result.message);
      return result.profile;
    },
    onSuccess: (profile) => {
      queryClient.invalidateQueries({ queryKey: ['vault-profiles'] });
      toast.success(`Vault key renamed to "${profile.profileName}".`);
    },
    onError: (error: Error) => {
      toast.error(error.message || 'Failed to rename vault key.');
    },
  });
}
