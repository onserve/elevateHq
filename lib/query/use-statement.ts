import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  getStatementLines,
  getStatementReview,
  moveLines,
  type LineSelection,
  type LinesQuery,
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
      ]),
  });
}
