import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  changeAccountType,
  deleteDocument,
  getAccount,
  getAccountFindings,
  getAccounts,
  getOtherDocuments,
  renameAccount,
  reprocessDocument,
  unlockDocument,
  type AccountType,
  type ActionResult,
} from '@/lib/api/service/account-service';
import { compareAccounts } from '@/lib/api/service/compare-service';
import type { Schema } from '@/lib/api/types';

const POLL_MS = 10_000;

/** True while the backend is still reading the file. */
export function isReading(status: string | undefined) {
  return status === 'UPLOADED' || status === 'PROCESSING';
}

export function useAccountFindings(id: string) {
  return useQuery({ queryKey: ['documents', 'findings', id], queryFn: () => getAccountFindings(id) });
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

export function useAccount(id: string) {
  return useQuery({
    queryKey: ['documents', 'account', id],
    queryFn: () => getAccount(id),
    refetchInterval: (query) =>
      query.state.data?.account?.statements?.some((s) => isReading(s.status)) ? POLL_MS : false,
  });
}

// Under 'finance', so an import or a delete refreshes it.
export function useComparison(ids: string[], month: string | undefined) {
  return useQuery({
    queryKey: ['finance', 'compare', ids, month ?? null],
    queryFn: () => compareAccounts(ids, month),
  });
}

export function useChangeAccountType() {
  return useStatementAction(
    ({ id, type, importedLines }: { id: string; type: AccountType; importedLines?: number }) =>
      changeAccountType(id, type, importedLines),
  );
}

export function useOtherDocuments(page: number, size: number) {
  return useQuery({
    queryKey: ['documents', 'other', page, size],
    queryFn: () => getOtherDocuments(page, size),
    refetchInterval: (query) =>
      query.state.data?.content?.some((d) => isReading(d.status)) ? POLL_MS : false,
  });
}

/**
 * A refusal resolves with `ok: false`. The lists are refreshed either way.
 *
 * With `failure`, a refusal or an error is toasted here, so it is said even when the refresh
 * has removed the button. Without it, the caller says it where it happened. Either way there
 * is an `onError`, so QueryProvider's default handler doesn't toast a second time.
 */
function useStatementAction<Input>(action: (input: Input) => Promise<ActionResult>, failure?: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: action,
    // The variables may hold a statement password: don't keep them.
    gcTime: 0,
    onSuccess: (result) => {
      if (!result.ok && failure) toast.error(result.message ?? failure);
    },
    onError: () => {
      if (failure) toast.error(failure);
    },
    // A delete also removes imported lines from Finance.
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: ['documents'] }),
        queryClient.invalidateQueries({ queryKey: ['finance'] }),
        queryClient.invalidateQueries({ queryKey: ['dashboard'] }),
        queryClient.invalidateQueries({ queryKey: ['rules'] }),
        queryClient.invalidateQueries({ queryKey: ['income-sources'] }),
      ]),
  });
}

export function useRenameAccount() {
  return useStatementAction(({ id, name }: { id: string; name: string }) => renameAccount(id, name));
}

export function useReprocessDocument() {
  return useStatementAction((id: string) => reprocessDocument(id), 'The file could not be read again.');
}

export function useDeleteDocument() {
  return useStatementAction((id: string) => deleteDocument(id), 'The file could not be deleted.');
}

export function useUnlockDocument() {
  return useStatementAction(({ id, ...body }: { id: string } & Schema<'UnlockDocumentRequest'>) =>
    unlockDocument(id, body),
  );
}
