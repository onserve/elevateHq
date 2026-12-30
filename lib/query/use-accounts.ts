import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  deleteDocument,
  getAccounts,
  getOtherDocuments,
  renameAccount,
  reprocessDocument,
  unlockDocument,
  type ActionResult,
} from '@/lib/api/service/account-service';
import type { Schema } from '@/lib/api/types';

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

/** A refusal resolves with `ok: false`. The lists are refreshed either way. */
function useStatementAction<Input>(action: (input: Input) => Promise<ActionResult>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: action,
    // The variables may hold a statement password: don't keep them.
    gcTime: 0,
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['documents'] }),
  });
}

export function useRenameAccount() {
  return useStatementAction(({ id, name }: { id: string; name: string }) => renameAccount(id, name));
}

export function useReprocessDocument() {
  return useStatementAction((id: string) => reprocessDocument(id));
}

export function useDeleteDocument() {
  return useStatementAction((id: string) => deleteDocument(id));
}

export function useUnlockDocument() {
  return useStatementAction(({ id, ...body }: { id: string } & Schema<'UnlockDocumentRequest'>) =>
    unlockDocument(id, body),
  );
}
