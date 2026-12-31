import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import type { ActionResult } from '@/lib/api/action-result';
import {
  applyLoan,
  createLoan,
  deleteLoan,
  getLoan,
  getLoans,
  updateLoan,
  type LoanRequest,
} from '@/lib/api/service/loan-service';

// Under 'documents', so a change to a line or an import refreshes them.
export function useLoans() {
  return useQuery({ queryKey: ['documents', 'loans'], queryFn: () => getLoans() });
}

export function useLoan(id: string) {
  return useQuery({ queryKey: ['documents', 'loan', id], queryFn: () => getLoan(id) });
}

/** A refusal or an error is toasted here. A loan's rules change labels, so those lists refresh. */
function useLoanAction<Input, T>(action: (input: Input) => Promise<ActionResult<T>>, failure: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: action,
    onSuccess: (result) => {
      if (!result.ok) toast.error(result.message ?? failure);
    },
    onError: () => {
      toast.error(failure);
    },
    onSettled: () =>
      Promise.all(
        ['documents', 'rules', 'finance', 'dashboard', 'part-of-options'].map((key) =>
          queryClient.invalidateQueries({ queryKey: [key] }),
        ),
      ),
  });
}

export function useSaveLoan() {
  return useLoanAction(
    ({ id, body }: { id?: string; body: LoanRequest }) => (id ? updateLoan(id, body) : createLoan(body)),
    'The loan could not be saved.',
  );
}

export function useApplyLoan() {
  return useLoanAction(
    ({ id, importedLines }: { id: string; importedLines: number }) => applyLoan(id, importedLines),
    'The imported lines could not be changed.',
  );
}

export function useDeleteLoan() {
  return useLoanAction(
    ({ id, importedLines }: { id: string; importedLines: number }) => deleteLoan(id, importedLines),
    'The loan could not be deleted.',
  );
}
