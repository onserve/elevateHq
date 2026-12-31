'use client';

import { Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { TransactionForm } from '@/components/finance/transaction-form';
import { KindPill } from '@/components/shared/kind-pill';
import { LoadingState } from '@/components/shared/loading-state';
import { formatMoney } from '@/components/shared/money';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import type { FinanceLine } from '@/lib/api/service/overview-service';
import { useDeleteTransaction, useTransaction } from '@/lib/query/use-finance';

const date = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });

function money({ amount, currency, direction }: FinanceLine) {
  const value = formatMoney(direction === 'IN' ? amount : -amount, { signed: true });
  return currency === 'KES' ? value : value.replace('KES', currency);
}

function EditTyped({ line: { id, currency }, onDone }: { line: FinanceLine; onDone: () => void }) {
  const { data, isError } = useTransaction(id);
  if (isError) return <p role="alert" className="text-sm">This transaction could not be loaded.</p>;
  if (!data) return <LoadingState label="Loading the transaction" />;
  return <TransactionForm transactionData={data} amountLabel={`Amount (${currency})`} onCancel={onDone} onSuccess={onDone} />;
}

/** The lines of one page. A statement line opens its statement; only a typed one is changed here. */
export function TransactionRows({ lines }: { lines: FinanceLine[] }) {
  const router = useRouter();
  const remove = useDeleteTransaction();
  const [editing, setEditing] = useState<FinanceLine | null>(null);
  const [removing, setRemoving] = useState<FinanceLine | null>(null);

  if (!lines.length) return <p className="text-sm text-muted-foreground">No transactions found.</p>;

  return (
    <>
      <ul aria-label="Transactions" className="divide-y rounded-xl border bg-card shadow-sm">
        {lines.map((line) => (
          <li key={line.id} className="flex flex-wrap items-center gap-3 px-4 py-3 text-sm">
            <div className="min-w-0 flex-[1_1_240px]">
              <p className="font-medium">{line.description}</p>
              <p className="text-xs text-muted-foreground">
                {[
                  date.format(new Date(line.date)),
                  line.category,
                  line.statementId ? line.accountName : (line.account ?? 'Typed by you'),
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
            </div>
            <KindPill kind={line.kind} />
            <span className="w-32 text-right font-semibold tabular-nums">{money(line)}</span>
            <span className="flex w-40 justify-end gap-1">
              {line.statementId ? (
                <Button asChild variant="ghost" size="sm">
                  <Link href={`/statements/${line.statementId}`} aria-label={`Open the statement with ${line.description}`}>
                    Statement
                  </Link>
                </Button>
              ) : (
                <>
                  <Button variant="ghost" size="sm" aria-label={`Edit ${line.description}`} onClick={() => setEditing(line)}>
                    Edit
                  </Button>
                  <Button variant="ghost" size="icon" aria-label={`Delete ${line.description}`} onClick={() => setRemoving(line)}>
                    <Trash2 aria-hidden="true" className="size-4 text-destructive" />
                  </Button>
                </>
              )}
            </span>
          </li>
        ))}
      </ul>

      <Dialog open={!!editing} onOpenChange={(open) => !open && setEditing(null)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Edit Transaction</DialogTitle>
          </DialogHeader>
          {editing && (
            <EditTyped
              line={editing}
              onDone={() => {
                setEditing(null);
                router.refresh();
              }}
            />
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={!!removing} onOpenChange={(open) => !open && setRemoving(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Delete Transaction</DialogTitle>
          </DialogHeader>
          <p className="text-sm">Delete {removing?.description}? This cannot be undone.</p>
          <div className="flex justify-end gap-3">
            <Button variant="outline" onClick={() => setRemoving(null)}>Cancel</Button>
            <Button
              variant="destructive"
              onClick={() => {
                if (removing) remove.mutate(removing.id, { onSuccess: () => router.refresh() });
                setRemoving(null);
              }}
            >
              Delete
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
