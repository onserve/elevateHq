'use client';

import { CircleAlert, CircleCheck, CircleHelp } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { KINDS } from '@/components/shared/kinds';
import { formatMoney } from '@/components/shared/money';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import {
  answerMemberQuestion,
  answerQuestion,
  applyRule,
  changeLine,
  checkLine,
  closeQuestion,
  type LearntRule,
  type LineChange,
  type LineKind,
  type StatementLine,
  type StatementReview,
  type WriteResult,
} from '@/lib/api/service/statement-service';
import { useLineOptions, useLineWrite, useStatementLine } from '@/lib/query/use-statement';
import { cn } from '@/lib/utils';
import { LineLinks } from './line-links';

const PANEL = 'flex min-w-0 flex-[1_1_340px] flex-col gap-[18px] rounded-xl border bg-muted/40 p-[22px] shadow-sm';
const LABEL = 'text-xs font-bold tracking-wider text-muted-foreground uppercase';
const WARNING = 'flex flex-col gap-2.5 rounded-[10px] border border-amber-200 bg-amber-50 p-3.5 dark:border-amber-800 dark:bg-amber-950';
const DONE = 'flex items-center gap-2 rounded-[10px] bg-green-50 px-3.5 py-2.5 text-[13px] font-medium text-green-700 dark:bg-green-950 dark:text-green-300';

const MEANS: Record<LineKind, string> = {
  INCOME: 'Yours, from outside, so it counts as income.',
  SPENDING: 'Paid out for good, so it counts as spending.',
  SAVED: 'Put aside, and you get it back. Not spending.',
  LOAN: 'Borrowed or repaid. Not income; interest and fees are its cost.',
  GROUP_MONEY: 'Not yours: you look after it for the group.',
  MOVED: 'Between your own accounts. Counted once.',
  NOT_SURE: 'We ask you once, then remember.',
};

const PICKABLE = (Object.keys(KINDS) as LineKind[]).filter((k) => k !== 'NOT_SURE');
const PART_GROUPS = [
  ['GROUP', 'Groups'],
  ['LOAN', 'Loans'],
  ['WORK', 'Work'],
  ['GOAL', 'Goals'],
] as const;
const CATEGORY_GROUPS = [
  ['INCOME', 'Income'],
  ['SPENDING', 'Spending'],
] as const;

const day = new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: 'short', timeZone: 'UTC' });
const transactions = (n: number) => `${n.toLocaleString('en-US')} imported ${n === 1 ? 'transaction' : 'transactions'}`;
const money = (value: number) => formatMoney(Math.abs(value), { currency: false, decimals: 2 });

export function LinePanel({
  statementId,
  review,
  lineId,
  listed,
}: {
  statementId: string;
  review: StatementReview;
  lineId: string | undefined;
  /** The line as the list has it, shown until it is fetched on its own. */
  listed: StatementLine | undefined;
}) {
  const fetched = useStatementLine(statementId, lineId);
  const line = fetched.data === undefined ? listed : fetched.data;
  // Here rather than on the line, so the question about imported lines stays when another line is opened.
  const write = useLineWrite();
  const [ask, setAsk] = useState<LearntRule>();
  const run: Run = (call, onOk) =>
    write.mutate(call, {
      onSuccess: (result) => {
        if (!result.ok) return;
        for (const rule of result.rules) {
          const others = rule.linesLabelled ?? 0;
          if (others > 0) {
            toast.success(`${others.toLocaleString('en-US')} other ${others === 1 ? 'line' : 'lines'} to review labelled too.`);
          }
        }
        // Imported lines change only when the user agrees to their number (ADR 0004).
        const imported = result.rules.find((rule) => (rule.importedLines ?? 0) > 0);
        if (imported) setAsk(imported);
        onOk?.();
      },
    });
  const apply = ({ id, importedLines }: LearntRule) =>
    write.mutate(() => applyRule(id!, importedLines!), {
      onSuccess: (result) => {
        if (result.ok) toast.success(`${transactions(importedLines!)} changed.`);
      },
    });

  return (
    <aside aria-label="Selected transaction" className={PANEL}>
      {line ? (
        // Keyed, so a half-typed amount does not move to another line.
        <Line key={line.id} statementId={statementId} review={review} line={line} pending={write.isPending} run={run} />
      ) : (
        <>
          <p className={LABEL}>Selected transaction</p>
          {fetched.isError ? (
            <div className="flex flex-col items-start gap-2">
              <p role="alert" className="text-sm">The transaction could not be loaded.</p>
              <Button variant="outline" size="sm" onClick={() => fetched.refetch()}>Try again</Button>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">
              {fetched.data === null ? 'This transaction is no longer there.' : 'Pick a transaction to see it here.'}
            </p>
          )}
        </>
      )}
      <AlertDialog open={!!ask} onOpenChange={(open) => !open && setAsk(undefined)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Also change {transactions(ask?.importedLines ?? 0)}?</AlertDialogTitle>
            <AlertDialogDescription>
              {ask?.description ? `${ask.description}. ` : ''}They are already in Finance. If you keep them, they stay as they are.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep them</AlertDialogCancel>
            <AlertDialogAction onClick={() => ask && apply(ask)}>Change them</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </aside>
  );
}

type Run = (call: () => Promise<WriteResult>, onOk?: () => void) => void;

function Line({
  statementId,
  review,
  line,
  pending,
  run,
}: {
  statementId: string;
  review: StatementReview;
  line: StatementLine;
  pending: boolean;
  run: Run;
}) {
  const { categories, partOf } = useLineOptions();
  const change = (value: LineChange) => run(() => changeLine(statementId, line.id!, value));

  const kind = line.kind ?? 'NOT_SURE';
  const credit = line.direction === 'CREDIT';
  const currency = review.statement?.currency || 'KES';
  const account = review.account;
  // Both are answered by saying what the line is.
  const question =
    line.question?.type === 'NOT_SURE_PAYMENT' || line.question?.type === 'MATCH_DROPPED' ? line.question : undefined;
  const asking = question?.status === 'OPEN';
  const member = line.question?.type === 'GROUP_MEMBER' ? line.question : undefined;
  const why = line.labelledBy !== 'USER' && line.reason ? line.reason : `${KINDS[kind].label}: ${MEANS[kind]}`;
  const part = line.partOf ? `${line.partOf.type}:${line.partOf.id}` : '';
  // The line's own choice is listed even while the options are loading.
  const parts = line.partOf && !partOf.some((p) => p.id === line.partOf!.id) ? [...partOf, line.partOf] : partOf;
  const own = line.category;
  // Only the categories of the line's kind fit it. A Not sure line takes those of the way the money went.
  const unsure = kind === 'NOT_SURE';
  const categoryKind = unsure ? (credit ? 'INCOME' : 'SPENDING') : kind;
  const cats = (own && !categories.some((c) => c.id === own.id) ? [...categories, own] : categories).filter((c) => c.kind === categoryKind);
  const noCategory = line.kindFixed
    ? 'A line of the loan itself is always Loan and has no category.'
    : categoryKind !== 'INCOME' && categoryKind !== 'SPENDING'
      ? `${KINDS[kind].label} has no categories. Only Income and Spending do.`
      : undefined;

  const pick = (next: LineKind, categoryId = own?.kind === next ? own.id : undefined) => {
    // With a question open, the choice is its answer, so it becomes a rule.
    if (asking) {
      return run(() =>
        answerQuestion(question.id!, {
          kind: next,
          categoryId,
          partOfType: line.partOf?.type,
          partOfId: line.partOf?.id,
        }),
      );
    }
    if (next !== line.kind) change(categoryId && unsure ? { kind: next, category: { id: categoryId } } : { kind: next });
  };

  const pickCategory = (id: string) => {
    if (!unsure) return change({ category: id ? { id } : {} });
    // On a Not sure line the category says the kind too.
    if (id) pick(categoryKind as LineKind, id);
  };

  return (
    <>
      <div>
        <p className={cn(LABEL, 'mb-2')}>Selected transaction</p>
        <h2 className="text-lg font-bold [overflow-wrap:anywhere]">{line.description ?? line.counterparty ?? 'Transaction'}</h2>
        <p className="mt-0.5 text-[13px] text-muted-foreground">
          {[
            line.date && day.format(new Date(line.date)),
            account?.displayName,
          ]
            .filter(Boolean)
            .join(' · ')}
        </p>
        <p className={cn('mt-2 text-[26px] leading-8 font-bold tabular-nums', credit && 'text-emerald-700 dark:text-emerald-400')}>
          {line.amount == null ? '—' : `${credit ? '+' : '−'}${currency} ${money(line.amount)}`}
        </p>
      </div>

      {asking && (
        <div className={WARNING}>
          <p className="flex items-center gap-2 text-sm font-bold">
            <CircleHelp aria-hidden="true" className="size-4 shrink-0 text-amber-700" />
            {question.prompt}
          </p>
          {question.detail && <p className="text-[13px]">{question.detail}</p>}
          <p className="text-xs text-muted-foreground">
            Choose what it is below. Your answer becomes a rule, so you are asked once.
          </p>
          <Button variant="outline" size="sm" className="self-start" disabled={pending} onClick={() => run(() => closeQuestion(question.id!, 'dismiss'), () => toast.success('You will not be asked about this payee.'))}>
            Don’t ask me
          </Button>
        </div>
      )}
      {question?.status === 'ANSWERED' && line.labelledBy === 'ANSWER' && (
        <div className={cn(DONE, 'items-start justify-between')}>
          <p>Answered. Payments like this are filed the same way from now on.</p>
          <Button variant="outline" size="sm" className="text-foreground" disabled={pending} onClick={() => run(() => closeQuestion(question.id!, 'undo'))}>
            Undo
          </Button>
        </div>
      )}

      {member?.status === 'OPEN' && (
        <div className={WARNING}>
          <p className="flex items-center gap-2 text-sm font-bold">
            <CircleHelp aria-hidden="true" className="size-4 shrink-0 text-amber-700" />
            {member.prompt}
          </p>
          {member.detail && <p className="text-[13px]">{member.detail}</p>}
          <div className="flex flex-wrap gap-2">
            <Button size="sm" disabled={pending} onClick={() => run(() => answerMemberQuestion(member.id!, true))}>
              Yes, a member
            </Button>
            <Button variant="outline" size="sm" disabled={pending} onClick={() => run(() => answerMemberQuestion(member.id!, false))}>
              No, it is mine
            </Button>
          </div>
        </div>
      )}
      {member?.status === 'ANSWERED' && (
        <div className={cn(DONE, 'items-start justify-between')}>
          <p>Answered.</p>
          <Button variant="outline" size="sm" className="text-foreground" disabled={pending} onClick={() => run(() => closeQuestion(member.id!, 'undo'))}>
            Undo
          </Button>
        </div>
      )}

      <Check statementId={statementId} line={line} currency={currency} pending={pending} run={run} />

      <div>
        <p className={cn(LABEL, 'mb-2')}>What it is</p>
        <div role="group" aria-label="What it is" className="grid grid-cols-3 gap-1.5">
          {PICKABLE.map((k) => (
            <button
              key={k}
              type="button"
              aria-pressed={kind === k}
              disabled={pending || line.kindFixed}
              className={cn(
                'flex min-h-10 items-center gap-1.5 rounded-lg border px-2.5 text-left text-[13px] disabled:cursor-not-allowed',
                kind === k ? cn(KINDS[k].pill, 'font-bold') : 'bg-background font-medium disabled:opacity-50',
              )}
              onClick={() => pick(k)}
            >
              <span aria-hidden="true" className={cn('size-2 shrink-0 rounded-[2px]', KINDS[k].swatch)} />
              {KINDS[k].label}
            </button>
          ))}
        </div>
        <p className="mt-2.5 text-[13px]">{why}</p>
      </div>

      <div className="grid grid-cols-2 gap-2.5">
        <label className="flex min-w-0 flex-col gap-1.5 text-xs font-semibold text-muted-foreground">
          Part of
          <select
            className="h-10 w-full rounded-lg border bg-background px-2 text-sm text-foreground"
            value={part}
            disabled={pending}
            onChange={(event) => {
              const chosen = parts.find((p) => `${p.type}:${p.id}` === event.target.value);
              change({ partOf: chosen ? { type: chosen.type, id: chosen.id } : {} });
            }}
          >
            <option value="">Nothing</option>
            {PART_GROUPS.map(([type, name]) => {
              const found = parts.filter((p) => p.type === type);
              return found.length === 0 ? null : (
                <optgroup key={type} label={name}>
                  {found.map((p) => (
                    <option key={p.id} value={`${p.type}:${p.id}`}>{p.name}</option>
                  ))}
                </optgroup>
              );
            })}
          </select>
        </label>
        <label className="flex min-w-0 flex-col gap-1.5 text-xs font-semibold text-muted-foreground">
          Category
          <select
            className="h-10 w-full rounded-lg border bg-background px-2 text-sm text-foreground"
            value={cats.find((c) => c.id === own?.id)?.id ?? ''}
            disabled={pending || line.kindFixed || cats.length === 0}
            aria-describedby={noCategory ? 'no-category' : undefined}
            onChange={(event) => pickCategory(event.target.value)}
          >
            <option value="">No category</option>
            {CATEGORY_GROUPS.map(([type, name]) => {
              const found = cats.filter((c) => c.kind === type);
              return found.length === 0 ? null : (
                <optgroup key={type} label={name}>
                  {found.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </optgroup>
              );
            })}
          </select>
        </label>
        {noCategory && (
          <p id="no-category" className="col-span-2 text-xs text-muted-foreground">{noCategory}</p>
        )}
      </div>

      <LineLinks line={line} accountName={account?.displayName} />
    </>
  );
}

/** "1,450.50" or "1450.50" as a number; undefined unless it is above zero with at most two decimals. */
function parseAmount(text: string) {
  const typed = text.trim();
  // A comma is only a thousands separator: "1450,50" is not 145050.
  if (!/^(\d+|\d{1,3}(,\d{3})+)(\.\d{1,2})?$/.test(typed)) return undefined;
  const value = Number(typed.replaceAll(',', ''));
  return value > 0 ? value : undefined;
}

function Check({
  statementId,
  line,
  currency,
  pending,
  run,
}: {
  statementId: string;
  line: StatementLine;
  currency: string;
  pending: boolean;
  run: Run;
}) {
  const [draft, setDraft] = useState<string>();
  const [invalid, setInvalid] = useState(false);
  const { check, amount } = line;

  const checked = !!check?.confirmedAt;
  if (!check || amount == null || (!check.needed && !checked)) return null;

  const fromBalance = check.amountFromBalance;
  const save = () => {
    const value = parseAmount(draft ?? '');
    if (value === undefined) return setInvalid(true);
    setInvalid(false);
    run(
      () => checkLine(statementId, line.id!, value),
      () => setDraft(undefined),
    );
  };

  if (checked && draft === undefined) {
    return (
      <div className={cn(DONE, 'justify-between')}>
        <p className="flex items-center gap-2">
          <CircleCheck aria-hidden="true" className="size-4 shrink-0" />
          You checked this line. Amount: {money(amount)}.
        </p>
        <Button variant="outline" size="sm" className="text-foreground" onClick={() => setDraft(String(amount))}>
          Fix it
        </Button>
      </div>
    );
  }

  return (
    <div className={WARNING}>
      <p className="flex items-center gap-2 text-sm font-bold">
        <CircleAlert aria-hidden="true" className="size-4 shrink-0 text-amber-700" />
        Check this line
      </p>
      {check.asRead && (
        <>
          <p className="text-xs text-muted-foreground">As read from the PDF</p>
          <p className="-mt-1.5 rounded-md border border-amber-200 bg-background px-2.5 py-2 font-mono text-[13px] [overflow-wrap:anywhere] dark:border-amber-800">
            {check.asRead}
          </p>
        </>
      )}
      <p className="text-[13px]">
        {fromBalance != null
          ? `The balance after this line only works if the amount is ${money(fromBalance)}.`
          : 'This line was read with low confidence. Compare the amount with your statement.'}
      </p>
      {draft === undefined ? (
        <div className="flex flex-wrap gap-2">
          <Button size="sm" disabled={pending} onClick={() => run(() => checkLine(statementId, line.id!))}>
            Yes, {money(amount)} is right
          </Button>
          <Button variant="outline" size="sm" onClick={() => setDraft(String(fromBalance ?? amount))}>
            Fix it
          </Button>
        </div>
      ) : (
        <form
          className="flex flex-wrap items-end gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            save();
          }}
        >
          <label className="flex flex-col gap-1 text-xs font-semibold">
            Amount, {currency}
            <input
              type="text"
              inputMode="decimal"
              value={draft}
              aria-invalid={invalid}
              onChange={(event) => setDraft(event.target.value)}
              className="h-10 w-36 rounded-lg border border-emerald-700 bg-background px-2.5 text-sm"
            />
          </label>
          <Button type="submit" size="sm" disabled={pending}>Save</Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              setDraft(undefined);
              setInvalid(false);
            }}
          >
            Cancel
          </Button>
          {invalid && <p role="alert" className="w-full text-xs text-red-700 dark:text-red-300">Enter an amount above zero, with at most two decimals.</p>}
        </form>
      )}
    </div>
  );
}
