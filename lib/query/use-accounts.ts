import { useQuery } from '@tanstack/react-query';
import { getAccounts, getOtherDocuments } from '@/lib/api/service/account-service';

const POLL_MS = 10_000;

/** True while the backend is still reading the file. */
export function isReading(status: string | undefined) {
  return status === 'UPLOADED' || status === 'PROCESSING';
}

// Both keys start with 'documents', so an upload or import refreshes them.
export function useAccounts() {
  return useQuery({
    queryKey: ['documents', 'accounts'],
    queryFn: () => getAccounts(),
    refetchInterval: (query) => {
      const data = query.state.data;
      const statements = [
        ...(data?.statementsWithoutAccount ?? []),
        ...(data?.groups ?? []).flatMap((g) => (g.accounts ?? []).flatMap((a) => a.statements ?? [])),
      ];
      return statements.some((s) => isReading(s.status)) ? POLL_MS : false;
    },
  });
}

export function useOtherDocuments(page: number, size: number) {
  return useQuery({
    queryKey: ['documents', 'other', page, size],
    queryFn: () => getOtherDocuments(page, size),
    refetchInterval: (query) =>
      query.state.data?.content?.some((d) => isReading(d.status)) ? POLL_MS : false,
  });
}
