import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { PaginatedResponse, ApiError } from '@/lib/api/server-api-client';
import { getErrorMessage } from '@/lib/hooks/use-api-error';
import {
  uploadDocument,
  getRecentDocuments,
  getDocumentDetails,
  DocumentRecord,
  getExtractedTransactions,
  submitSelectedTransactions,
  SelectTransactionsRequest,
  unselectTransactions,
  UnselectTransactionsRequest,
} from '@/lib/api/service/document-service';
import { toast } from 'sonner';
import { UploadError } from '@/lib/api/upload-error';
import type { Schema } from '@/lib/api/types';

export type UploadInput = Pick<
  Schema<'DocumentUploadRequest'>,
  'declaredType' | 'password' | 'savePassword' | 'passwordLabel' | 'vaultProfileId' | 'uploadAnyway'
> & { file: File };

export function useRecentDocuments(page = 0, size = 10) {
  return useQuery({
    queryKey: ['documents', 'recent', page, size],
    queryFn: () => getRecentDocuments({ page, size }),
    staleTime: 5 * 60 * 1000,
    refetchInterval: (query) => {
      const data = query.state.data as PaginatedResponse<DocumentRecord> | undefined;
      const hasProcessing = data?.content?.some(
        (doc) => doc.status === 'PROCESSING' || doc.status === 'UPLOADED'
      );
      return hasProcessing ? 20000 : false;
    },
  });
}

export function useDocument(id: string) {
  return useQuery({
    queryKey: ['documents', id],
    queryFn: () => getDocumentDetails(id),
    enabled: !!id,
    refetchInterval: (query) => {
      // Auto-refresh if the document is still processing
      const data = query.state.data as DocumentRecord | undefined;
      return data?.status === 'PROCESSING' ? 20000 : false;
    },
  });
}

export function useUploadDocument() {
  const queryClient = useQueryClient();

  return useMutation({
    // The variables hold the statement password: don't keep them once the screen is gone.
    gcTime: 0,
    // The upload screen explains a refusal where it happened. Without this, QueryProvider's
    // default handler would toast every one, including the expected locked-file step.
    onError: () => {},
    mutationFn: async ({ file, ...fields }: UploadInput) => {
      const formData = new FormData();
      formData.append('file', file);
      for (const [name, value] of Object.entries(fields)) formData.append(name, String(value));
      const result = await uploadDocument(formData);
      if (!result.ok) {
        throw new UploadError(result.status, result.message, result.code);
      }
      return result.document;
    },
    onSuccess: (_document, { savePassword }) => {
      queryClient.invalidateQueries({ queryKey: ['documents'] });
      if (savePassword) queryClient.invalidateQueries({ queryKey: ['vault-profiles'] });
      toast.success('Document uploaded successfully.');
    },
  });
}

export function useExtractedTransactions(documentId: string, selected = false, page = 0, size = 20) {
  return useQuery({
    queryKey: ['documents', documentId, 'transactions', selected, page, size],
    queryFn: () => getExtractedTransactions(documentId, { selected, page, size }),
    enabled: !!documentId,
  });
}

export function useSubmitTransactions(documentId: string) {
  const queryClient = useQueryClient();
  
  return useMutation({
    mutationFn: (request: SelectTransactionsRequest) => submitSelectedTransactions(documentId, request),
    onSuccess: (result, { selectedTransactions }) => {
      queryClient.invalidateQueries({ queryKey: ['documents'] });
      const skipped = result.skipped ?? 0;
      if (skipped === 0) {
        toast.success('Transactions imported successfully.');
        return;
      }
      // No count of what was imported: the response has none, and lines imported before aren't in `skipped`.
      const reason = `${skipped} ${skipped === 1 ? 'line was' : 'lines were'} skipped: already imported from another statement.`;
      if (skipped >= selectedTransactions.length) toast.info(`Nothing was imported. ${reason}`);
      else toast.success(`Transactions imported. ${reason}`);
    },
    onError: (error: ApiError) => {
      toast.error(getErrorMessage(error, 'Failed to import transactions.'));
    },
  });
}

export function useUnselectTransactions(documentId: string) {
  const queryClient = useQueryClient();
  
  return useMutation({
    mutationFn: (request: UnselectTransactionsRequest) => unselectTransactions(documentId, request),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['documents'] });
      toast.success('Transactions unselected and reverted successfully.');
    },
    onError: (error: ApiError) => {
      toast.error(getErrorMessage(error, 'Failed to unselect transactions.'));
    },
  });
}
