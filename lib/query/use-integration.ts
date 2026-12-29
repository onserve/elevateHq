import { useQuery } from '@tanstack/react-query';
import { getEmailSenders, getGoogleStatus } from '@/lib/api/service/integration-service';

export const googleStatusKey = ['google-integration-status'] as const;
export const emailSendersKey = ['email-senders'] as const;

export function useGoogleStatus() {
  return useQuery({
    queryKey: googleStatusKey,
    queryFn: () => getGoogleStatus(),
    staleTime: 60 * 1000,
  });
}

export function useEmailSenders() {
  return useQuery({
    queryKey: emailSendersKey,
    queryFn: () => getEmailSenders(),
    staleTime: 60 * 1000,
  });
}
