import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  applyGroup,
  createGroup,
  deleteGroup,
  getGroup,
  getGroupFigures,
  getGroupFiguresFor,
  getGroups,
  updateGroup,
  type GroupRequest,
  type GroupResult,
} from '@/lib/api/service/group-service';

export function useGroups() {
  return useQuery({ queryKey: ['groups'], queryFn: () => getGroups() });
}

// Figures sit under 'documents', so an import or a relabelled line refreshes them.
export function useGroupFigures() {
  return useQuery({ queryKey: ['documents', 'group-figures'], queryFn: () => getGroupFigures() });
}

export function useGroup(id: string) {
  return useQuery({ queryKey: ['groups', id], queryFn: () => getGroup(id) });
}

export function useGroupFiguresFor(id: string, month: string) {
  return useQuery({ queryKey: ['documents', 'group-figures', id, month], queryFn: () => getGroupFiguresFor(id, month) });
}

/** A refusal or an error is toasted here. A group's rules change labels, so those lists refresh. */
function useGroupAction<Input, T>(action: (input: Input) => Promise<GroupResult<T>>, failure: string) {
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
        ['groups', 'rules', 'income-sources', 'documents', 'finance', 'dashboard', 'part-of-options'].map((key) =>
          queryClient.invalidateQueries({ queryKey: [key] }),
        ),
      ),
  });
}

export function useSaveGroup() {
  return useGroupAction(
    ({ id, body }: { id?: string; body: GroupRequest }) => (id ? updateGroup(id, body) : createGroup(body)),
    'The group could not be saved.',
  );
}

export function useApplyGroup() {
  return useGroupAction(
    ({ id, importedLines }: { id: string; importedLines: number }) => applyGroup(id, importedLines),
    'The imported lines could not be changed.',
  );
}

export function useDeleteGroup() {
  return useGroupAction(
    ({ id, importedLines }: { id: string; importedLines: number }) => deleteGroup(id, importedLines),
    'The group could not be deleted.',
  );
}
