import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  addCategory,
  addIncomeSource,
  deleteRule,
  getCategories,
  getIncomeSources,
  getRules,
  type ActionResult,
  type IncomeSourceRequest,
} from '@/lib/api/service/category-service';
import type { Schema } from '@/lib/api/types';

export const useCategories = () => useQuery({ queryKey: ['categories'], queryFn: () => getCategories() });
export const useIncomeSources = () => useQuery({ queryKey: ['income-sources'], queryFn: () => getIncomeSources() });
export const useRules = () => useQuery({ queryKey: ['rules'], queryFn: () => getRules() });

/** A refusal or an error is toasted here. */
function useAction<Input, Result extends ActionResult>(action: (input: Input) => Promise<Result>, failure: string, keys: string[]) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: action,
    onSuccess: (result) => {
      if (!result.ok) toast.error(result.message ?? failure);
    },
    onError: () => {
      toast.error(failure);
    },
    onSettled: () => Promise.all(keys.map((key) => queryClient.invalidateQueries({ queryKey: [key] }))),
  });
}

export function useAddCategory() {
  return useAction((body: Schema<'AddCategoryRequest'>) => addCategory(body), 'The category could not be added.', [
    'categories',
  ]);
}

export function useAddIncomeSource() {
  return useAction((body: IncomeSourceRequest) => addIncomeSource(body), 'It could not be added.', [
    'income-sources',
    'part-of-options',
  ]);
}

export function useDeleteRule() {
  return useAction(
    ({ id, importedLines }: { id: string; importedLines: number }) => deleteRule(id, importedLines),
    'The rule could not be removed.',
    ['rules', 'groups', 'income-sources', 'documents', 'finance', 'dashboard'],
  );
}
