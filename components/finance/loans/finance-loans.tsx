'use client';

import { Plus } from 'lucide-react';
import Link from 'next/link';
import { LoadingState } from '@/components/shared/loading-state';
import { Button } from '@/components/ui/button';
import { useLoans } from '@/lib/query/use-loans';
import { details, owedText } from './loan-model';

/** "Your loans" on the Finance page without the overview, which has its own loans section. */
export function FinanceLoans() {
  const loans = useLoans();

  return (
    <section aria-label="Your loans" className="mb-10 flex flex-col gap-3">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold">Your loans</h2>
          <p className="text-[13px] text-muted-foreground">What you borrowed, and what you still owe.</p>
        </div>
        <Button asChild variant="outline">
          <Link href="/finance/loans">
            <Plus aria-hidden="true" />
            Describe a loan
          </Link>
        </Button>
      </div>
      {loans.isPending ? (
        <LoadingState label="Loading your loans" />
      ) : !loans.data ? (
        <div className="flex items-center gap-3">
          <p role="alert" className="text-sm">Your loans could not be loaded.</p>
          <Button variant="outline" size="sm" onClick={() => loans.refetch()}>Try again</Button>
        </div>
      ) : loans.data.length === 0 ? (
        <p className="text-sm text-muted-foreground">No loans described yet.</p>
      ) : (
        <ul className="grid gap-4 lg:grid-cols-2">
          {loans.data.map((loan) => (
            <li key={loan.id} className="rounded-xl border bg-card px-5 py-4 shadow-sm">
              <p className="flex flex-wrap justify-between gap-2 text-sm">
                <strong>{loan.name}</strong>
                <span>{owedText(loan)}</span>
              </p>
              <p className="mt-1 text-xs text-muted-foreground">{details(loan)}</p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
