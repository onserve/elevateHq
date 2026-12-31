import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  getCategories,
  getPartOfOptions,
  getStatementLine,
  getStatementLines,
  getStatementReview,
  moveLines,
  type LineSelection,
  type LinesQuery,
  type WriteResult,
} from '@/lib/api/service/statement-service';
import { isReading } from './use-accounts';

// Under 'documents', so a delete, a re-read or an upload refreshes them.
export function useStatementReview(id: string) {
  return useQuery({
    queryKey: ['documents', 'statement', id],
    queryFn: () => getStatementReview(id),
    refetchInterval: (query) => (isReading(query.state.data?.statement?.status) ? 10_000 : false),
  });
}

export function useStatementLines(id: string, query: LinesQuery, enabled = true) {
  return useQuery({
    queryKey: ['documents', 'statement', id, 'lines', query],
    queryFn: () => getStatementLines(id, query),
    placeholderData: keepPreviousData,
    enabled,
  });
}

export function useMoveLines(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ to, selection }: { to: 'import' | 'undo-import'; selection: LineSelection }) =>
      moveLines(id, to, selection),
    onSuccess: (result, { to }) => {
      if (result.ok) {
        const lines = `${result.changed} ${result.changed === 1 ? 'transaction' : 'transactions'}`;
        toast.success(to === 'import' ? `${lines} imported into Finance.` : `${lines} moved back to review.`);
      } else if (result.status === 409) {
        toast.error('The lines changed since you selected them. Check the list and select again.');
      } else {
        toast.error(result.message ?? 'That did not work. Please try again.');
      }
    },
    onError: () => toast.error('That did not work. Please try again.'),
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

export function useStatementLine(id: string, lineId: string | undefined) {
  return useQuery({
    queryKey: ['documents', 'statement', id, 'line', lineId],
    queryFn: () => getStatementLine(id, lineId!),
    enabled: !!lineId,
  });
}

export function useLineOptions() {
  const categories = useQuery({ queryKey: ['categories'], queryFn: () => getCategories() });
  const partOf = useQuery({ queryKey: ['part-of-options'], queryFn: () => getPartOfOptions() });
  return { categories: categories.data ?? [], partOf: partOf.data ?? [] };
}

/** One change from the side panel: a label, a check or an answer. */
export function useLineWrite() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (write: () => Promise<WriteResult>) => write(),
    onSuccess: (result) => {
      if (!result.ok) toast.error(result.message ?? 'That did not work. Please try again.');
    },
    onError: () => toast.error('That did not work. Please try again.'),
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
