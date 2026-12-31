'use client';

import { FileText } from 'lucide-react';
import { useState } from 'react';
import { ListPagination } from '@/components/shared/list-pagination';
import { StatusPill, type StatusTone } from '@/components/shared/status-pill';
import { Button } from '@/components/ui/button';
import type { RegistryDocument } from '@/lib/api/service/account-service';
import { useOtherDocuments } from '@/lib/query/use-accounts';
import { failureText, dayMonth } from './format';
import { DeleteStatement, FailedStatementActions, UnlockStatement } from './statement-actions';

const PAGE_SIZE = 10;

function statusOf(document: RegistryDocument): [string, StatusTone] {
  if (document.status === 'NEEDS_PASSWORD') return ['Locked', 'warning'];
  if (document.status === 'QUOTA_EXCEEDED') return ['Not read, limit reached', 'danger'];
  if (document.status === 'FAILED' || document.embeddingStatus === 'FAILED') {
    return ['Couldn’t be read', 'danger'];
  }
  if (document.status === 'COMPLETED' && document.embeddingStatus !== 'PENDING') {
    return ['Read for the assistant', 'success'];
  }
  return ['Reading', 'info'];
}

export function OtherDocuments({ onRefused }: { onRefused: (message: string) => void }) {
  const [page, setPage] = useState(0);
  const { data, isPending, isError, refetch } = useOtherDocuments(page, PAGE_SIZE);
  const documents = data?.content ?? [];

  // The last row of the last page was deleted: go back to the page that is now last.
  if (page > 0 && data && !documents.length) setPage(Math.max(0, (data.totalPages ?? 1) - 1));

  // Nothing to show is the common case, and the board has no empty state for it.
  if (isPending || (!isError && !data?.totalElements)) return null;

  return (
    <section aria-label="Other documents">
      <h2 className="flex items-center gap-2 text-lg font-semibold">
        <FileText aria-hidden="true" className="size-5 text-muted-foreground" />
        Other documents
      </h2>
      <p className="mb-3 text-sm text-muted-foreground">
        Not extracted. The assistant reads them so it can answer questions about them.
      </p>
      {isError ? (
        <div role="alert" className="flex flex-wrap items-center gap-3 rounded-xl border p-4 text-sm">
          Your other documents could not be loaded.
          <Button variant="outline" onClick={() => refetch()}>
            Reload the list
          </Button>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border bg-card">
          <table className="w-full text-left text-sm">
            <thead className="border-b text-xs text-muted-foreground">
              <tr>
                {['Document', 'Kind', 'Arrived', 'Status'].map((heading) => (
                  <th key={heading} scope="col" className="px-4 py-3 font-medium">
                    {heading}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {documents.map((document) => {
                const [label, tone] = statusOf(document);
                return (
                  <tr key={document.id} className="border-b last:border-0">
                    <th scope="row" className="px-4 py-3 font-medium">
                      {document.filename}
                    </th>
                    <td className="px-4 py-3">{document.otherKind ?? '—'}</td>
                    <td className="whitespace-nowrap px-4 py-3">
                      {document.sourceChannel === 'GMAIL' ? 'From Gmail' : 'Uploaded'}
                      {document.uploadedDate && ` · ${dayMonth(document.uploadedDate)}`}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <StatusPill tone={tone}>{label}</StatusPill>
                        {document.status === 'FAILED' && failureText(document.failureReason) && (
                          <span className="text-xs text-muted-foreground">{failureText(document.failureReason)}</span>
                        )}
                        {(document.status === 'FAILED' || document.status === 'QUOTA_EXCEEDED') && (
                          <FailedStatementActions statement={document} />
                        )}
                        {document.status === 'NEEDS_PASSWORD' && (
                          <>
                            <UnlockStatement statement={document} onRefused={onRefused} />
                            <DeleteStatement statement={document} />
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {(data?.totalPages ?? 0) > 1 && data && (
            <div className="border-t p-4">
              <ListPagination data={data as Parameters<typeof ListPagination>[0]['data']} onPageChange={setPage} />
            </div>
          )}
        </div>
      )}
    </section>
  );
}
