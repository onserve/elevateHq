import { useQuery } from '@tanstack/react-query';
import { getLoan } from '@/lib/api/service/loan-service';

// Under 'documents', so a change to a line or an import refreshes it.
export function useLoan(id: string) {
  return useQuery({ queryKey: ['documents', 'loan', id], queryFn: () => getLoan(id) });
}
