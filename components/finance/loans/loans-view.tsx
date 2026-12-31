'use client';

import { ArrowLeft, Plus } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { withNumber } from '@/components/finance/groups/group-model';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { useAccounts } from '@/lib/query/use-accounts';
import { useGroups } from '@/lib/query/use-groups';
import { useApplyLoan, useDeleteLoan, useLoans, useSaveLoan } from '@/lib/query/use-loans';
import { LoanFormFields } from './loan-form';
import { blankLoan, details, owedText, toForm, toRequest, type LoanForm } from './loan-model';

const lines = (n: number) => `${n} imported ${n === 1 ? 'line' : 'lines'}`;

export function LoansView() {
  const loans = useLoans();
  const accounts = useAccounts();
  const groups = useGroups();
  const save = useSaveLoan();
  const apply = useApplyLoan();
  const remove = useDeleteLoan();
  // The loan being edited; undefined is a new one. `draft` holds unsaved changes.
  const [selected, setSelected] = useState<string>();
  const [draft, setDraft] = useState<LoanForm>();
  const [errors, setErrors] = useState<string[]>([]);
  /** Imported lines a saved loan's rules would change, waiting for the user's word. */
  const [confirm, setConfirm] = useState<{ id: string; importedLines: number }>();

  const saved = loans.data ?? [];
  const loan = saved.find((l) => l.id === selected);
  const form = draft ?? (loan ? toForm(loan) : blankLoan());
  const busy = save.isPending || remove.isPending;
  const waiting = loan?.importedLinesToChange ?? 0;

  const pick = (id?: string) => {
    setSelected(id);
    setDraft(undefined);
    setErrors([]);
  };

  const accountOptions = (accounts.data?.groups ?? [])
    .flatMap((g) => g.accounts ?? [])
    .flatMap((a) => (a.id ? [{ id: a.id, name: withNumber(a.displayName ?? a.nameOnStatement ?? 'Account', a.numberLast4) }] : []));
  if (loan?.account && !accountOptions.some((o) => o.id === loan.account?.accountId)) {
    accountOptions.push({ id: loan.account.accountId, name: withNumber(loan.account.name, loan.account.numberLast4) });
  }
  const groupOptions = (groups.data ?? []).map((g) => ({ id: g.id, name: g.name }));
  if (loan?.group && !groupOptions.some((o) => o.id === loan.group?.id)) groupOptions.push(loan.group);

  const submit = () => {
    const request = toRequest(form);
    if ('errors' in request) {
      setErrors(request.errors);
      return;
    }
    setErrors([]);
    save.mutate(
      { id: loan?.id, body: request.body },
      {
        onSuccess: (result) => {
          if (!result.ok) {
            if (result.message) setErrors([result.message]);
            return;
          }
          const { id, importedLinesToChange } = result.data.loan;
          pick(id);
          if (importedLinesToChange > 0) setConfirm({ id, importedLines: importedLinesToChange });
        },
      },
    );
  };

  const applyLines = (change: { id: string; importedLines: number }) =>
    apply.mutate(change, {
      onSuccess: async (result) => {
        if (result.ok || result.status !== 409) return;
        // The number is out of date: ask again with what it is now.
        const fresh = await loans.refetch();
        const count = fresh.data?.find((l) => l.id === change.id)?.importedLinesToChange;
        if (count) setConfirm({ id: change.id, importedLines: count });
      },
    });

  return (
    <div className="mx-auto flex max-w-[1180px] flex-col gap-6 p-8">
      <div>
        <Link href="/finance" className="inline-flex min-h-8 items-center gap-1.5 text-sm font-medium text-primary">
          <ArrowLeft aria-hidden="true" className="size-4" />
          Finance
        </Link>
        <h1 className="mt-1 text-3xl font-bold tracking-tight">Loans</h1>
        <p className="mt-1 max-w-[720px] text-[15px] text-muted-foreground">
          Describe each loan once. The app then finds its payout and repayments on your statements.
        </p>
      </div>

      {loans.isPending ? (
        <p role="status" className="text-sm text-muted-foreground">
          Loading your loans…
        </p>
      ) : !loans.data ? (
        <div role="alert" className="flex flex-col items-start gap-3">
          <p className="text-sm">Your loans could not be loaded.</p>
          <Button variant="outline" onClick={() => loans.refetch()}>
            Try again
          </Button>
        </div>
      ) : (
        <div className="flex flex-wrap items-start gap-6">
          <section
            aria-label="Describe the loan"
            className="min-w-0 flex-[1_1_520px] rounded-xl border bg-card p-6 shadow-sm"
          >
            <form
              noValidate
              className="flex flex-col gap-4"
              onSubmit={(e) => {
                e.preventDefault();
                submit();
              }}
            >
              <h2 className="text-[17px] font-bold">{loan ? loan.name : 'Describe a loan'}</h2>
              <fieldset disabled={busy} className="flex min-w-0 flex-col gap-4">
                <LoanFormFields form={form} accounts={accountOptions} groups={groupOptions} onChange={setDraft} />
              </fieldset>
                  {loan && waiting > 0 && (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-muted px-3.5 py-2.5">
                      <p className="text-[13px]">Its rules would also change {lines(waiting)}.</p>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={busy || apply.isPending}
                        onClick={() => setConfirm({ id: loan.id, importedLines: waiting })}
                      >
                        Change them…
                      </Button>
                    </div>
                  )}
                  {errors.length > 0 && (
                    <ul role="alert" className="text-sm text-destructive">
                      {errors.map((error) => (
                        <li key={error}>{error}</li>
                      ))}
                    </ul>
                  )}
                  <div className="flex flex-wrap gap-2 border-t pt-4">
                    <Button type="submit" disabled={busy || (!!loan && !draft)}>
                      {save.isPending ? 'Saving…' : 'Save loan'}
                    </Button>
                    {draft && (
                      <Button type="button" variant="outline" disabled={busy} onClick={() => pick(selected)}>
                        {loan ? 'Undo my changes' : 'Discard'}
                      </Button>
                    )}
                    {loan && (
                      <AlertDialog>
                        <AlertDialogTrigger asChild>
                          <Button type="button" variant="ghost" className="ml-auto text-destructive" disabled={busy}>
                            Delete loan
                          </Button>
                        </AlertDialogTrigger>
                        <AlertDialogContent>
                          <AlertDialogHeader>
                            <AlertDialogTitle>Delete {loan.name}?</AlertDialogTitle>
                            <AlertDialogDescription>
                              Its rules are removed and no payment is part of it any more.
                              {loan.importedLines > 0 &&
                                ` This also changes ${lines(loan.importedLines)}: they go back to Not sure yet, or to what another rule says.`}
                            </AlertDialogDescription>
                          </AlertDialogHeader>
                          <AlertDialogFooter>
                            <AlertDialogCancel>Keep it</AlertDialogCancel>
                            <AlertDialogAction
                              variant="destructive"
                              onClick={() =>
                                remove.mutate(
                                  { id: loan.id, importedLines: loan.importedLines },
                                  { onSuccess: (result) => result.ok && pick() },
                                )
                              }
                            >
                              Delete
                            </AlertDialogAction>
                          </AlertDialogFooter>
                        </AlertDialogContent>
                      </AlertDialog>
                    )}
                  </div>
                </form>
              </section>

          <section aria-label="Your loans" className="flex min-w-0 flex-[1_1_320px] flex-col gap-3">
            <h2 className="text-[17px] font-bold">Your loans</h2>
            {saved.length === 0 && <p className="text-sm text-muted-foreground">No loans described yet.</p>}
            {saved.map((l) => (
              <button
                key={l.id}
                type="button"
                aria-pressed={l.id === loan?.id}
                disabled={busy}
                onClick={() => pick(l.id)}
                className={`rounded-xl border bg-card px-4 py-3 text-left shadow-sm ${
                  l.id === loan?.id ? 'border-foreground' : ''
                }`}
              >
                <span className="flex flex-wrap justify-between gap-2 text-sm">
                  <strong>{l.name}</strong>
                  <span>{owedText(l)}</span>
                </span>
                <span className="mt-1 block text-xs text-muted-foreground">{details(l)}</span>
              </button>
            ))}
            {loan && (
              <Button variant="outline" className="self-start border-dashed" disabled={busy} onClick={() => pick()}>
                <Plus aria-hidden="true" />
                Add a loan
              </Button>
            )}
          </section>
        </div>
      )}

      <AlertDialog open={!!confirm} onOpenChange={(open) => !open && setConfirm(undefined)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Change imported lines too?</AlertDialogTitle>
            <AlertDialogDescription>
              The loan is saved. Its rules would also change {lines(confirm?.importedLines ?? 0)} on your Finance
              page.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Leave them</AlertDialogCancel>
            <AlertDialogAction onClick={() => confirm && applyLines(confirm)}>Change them</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
