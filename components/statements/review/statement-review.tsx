'use client';

import { ArrowLeft, ChevronRight, CircleAlert, CircleCheck, CircleX, FileText } from 'lucide-react';
import { useState } from 'react';
import { Breadcrumb } from '@/components/shared/breadcrumb';
import { KINDS } from '@/components/shared/kinds';
import { LoadingState } from '@/components/shared/loading-state';
import { formatMoney } from '@/components/shared/money';
import { StatusPill, type StatusTone } from '@/components/shared/status-pill';
import { Button } from '@/components/ui/button';
import type { StatementReview as Review } from '@/lib/api/service/statement-service';
import { isReading } from '@/lib/query/use-accounts';
import { useStatementReview } from '@/lib/query/use-statement';
import { cn } from '@/lib/utils';
import { dayMonth, failureText, readingText, TYPE_LABELS } from '../format';
import { StatementLines, type LinesFocus } from './statement-lines';

const CARD = 'rounded-xl border bg-card shadow-sm';

/** "November 2026", or "September 2026 – November 2026". */
function periodTitle({ periodStart, periodEnd }: NonNullable<Review['statement']>) {
  const month = (iso: string) =>
    new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(iso));
  const end = periodEnd ?? periodStart;
  if (!end) return null;
  const first = month(periodStart ?? end);
  return first === month(end) ? first : `${first} – ${month(end)}`;
}

function statusPill(status: string | undefined): [string, StatusTone] {
  if (isReading(status)) return ['Reading', 'info'];
  if (status === 'NEEDS_PASSWORD') return ['Locked', 'warning'];
  if (status === 'FAILED') return ['Couldn’t be read', 'danger'];
  if (status === 'QUOTA_EXCEEDED') return ['Not read, limit reached', 'danger'];
  return ['Processed', 'success'];
}

export function StatementReview({ statementId }: { statementId: string }) {
  const { data: review, isPending, isError, refetch } = useStatementReview(statementId);
  const [focus, setFocus] = useState<LinesFocus>({ state: 'TO_REVIEW', nonce: 0 });

  if (isPending) return <LoadingState label="Loading the statement" />;
  if (isError || !review?.statement) {
    return (
      <div className="flex flex-col items-start gap-3 p-8">
        <p role="alert">{isError ? 'The statement could not be loaded.' : 'This statement was not found.'}</p>
        {isError && (
          <Button variant="outline" onClick={() => refetch()}>
            Try again
          </Button>
        )}
        <Breadcrumb items={[{ label: 'Statements', href: '/statements', icon: ArrowLeft }]} />
      </div>
    );
  }

  const { statement, account } = review;
  const accountName = account?.displayName
    ? `${account.displayName}${account.numberLast4 ? ` ••${account.numberLast4}` : ''}`
    : null;
  const period = periodTitle(statement);
  const title = [accountName ?? statement.filename ?? 'Statement', period].filter(Boolean).join(' · ');

  return (
    <div className="flex min-h-full flex-col gap-5 p-4 pb-10 md:px-8 md:py-6">
      <Breadcrumb
        items={[
          { label: 'Statements', href: '/statements', icon: ArrowLeft },
          ...(account?.type ? [{ label: TYPE_LABELS[account.type] }] : []),
          // The account page (C11) does not exist yet, so this is not a link.
          ...(accountName ? [{ label: accountName }] : []),
          { label: period ?? statement.filename ?? 'Statement' },
        ]}
      />
      <Header review={review} title={title} onCheck={(state, lineId) => setFocus((f) => ({ state, lineId, nonce: f.nonce + 1 }))} />
      {isReading(statement.status) ? (
        <p role="status" className={cn(CARD, 'p-8 text-center text-sm text-muted-foreground')}>
          {readingText(statement)}
        </p>
      ) : (
        <>
          <Bars review={review} />
          {/* The selected transaction's side panel (C10) goes beside the list. */}
          <div className="flex flex-wrap items-start gap-5">
            <StatementLines key={focus.nonce} statementId={statementId} review={review} focus={focus} />
          </div>
        </>
      )}
    </div>
  );
}

function Header({
  review,
  title,
  onCheck,
}: {
  review: Review;
  title: string;
  onCheck: (state: LinesFocus['state'], lineId?: string) => void;
}) {
  const statement = review.statement!;
  const [label, tone] = statusPill(statement.status);
  const source = statement.sourceChannel === 'GMAIL' ? 'from Gmail' : 'uploaded';
  const uploaded = statement.uploadedDate ? `${source}${source === 'uploaded' ? '' : ','} ${dayMonth(statement.uploadedDate)}` : source;
  const confidence = statement.confidenceScore;
  const read = [
    statement.extractedTransactions != null && `${statement.extractedTransactions.toLocaleString('en-US')} lines read`,
    confidence != null && `${Math.round(confidence <= 1 ? confidence * 100 : confidence)}% confidence`,
  ]
    .filter(Boolean)
    .join(' · ');
  const failure = failureText(statement.failureReason);
  const amount = (value: number | undefined, sign = '') =>
    value == null ? '—' : `${value === 0 ? '' : sign}${formatMoney(value, { currency: false })}`;
  const tiles = [
    ['Opening', amount(statement.openingBalance)],
    ['Money in', amount(review.totalIn, '+')],
    ['Money out', amount(review.totalOut, '−')],
    ['Closing', amount(statement.closingBalance)],
  ];

  return (
    <section className={cn(CARD, 'flex flex-col gap-4 px-6 py-5')}>
      <div className="flex flex-wrap items-center gap-x-8 gap-y-5">
        <div className="flex min-w-0 flex-[1_1_360px] items-start gap-4">
          <span className="rounded-xl bg-[#e6efea] p-3 text-[#005d2d] dark:bg-[#005d2d]/40 dark:text-[#a9d5bd]">
            <FileText aria-hidden="true" className="size-7" />
          </span>
          <div className="min-w-0">
            <h1 className="text-[22px] leading-[30px] font-bold">{title}</h1>
            <p className="mt-0.5 mb-2 text-[13px] text-muted-foreground [overflow-wrap:anywhere]">
              {statement.filename} · {uploaded}
            </p>
            <div className="flex flex-wrap gap-1.5">
              <StatusPill tone={tone}>{label}</StatusPill>
              {read && <StatusPill>{read}</StatusPill>}
              <StatusPill>{(statement.importedTransactions ?? 0).toLocaleString('en-US')} imported</StatusPill>
            </div>
            {statement.status === 'FAILED' && failure && (
              <p className="mt-2 text-sm text-red-700 dark:text-red-300">It couldn’t be read: {failure}.</p>
            )}
          </div>
        </div>
        <div className="flex min-w-0 flex-[2_1_560px] flex-wrap items-center gap-2">
          {tiles.map(([name, value], index) => (
            <div key={name} className="contents">
              {index > 0 && <ChevronRight aria-hidden="true" className="size-4 text-muted-foreground" />}
              <div className="min-w-0 flex-[1_1_120px] rounded-[10px] border bg-background px-3.5 py-3">
                <p className="text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">{name}</p>
                <p className="mt-0.5 text-[17px] font-bold tabular-nums">{value}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
      <ReadingCheck review={review} onCheck={onCheck} />
    </section>
  );
}

/** The words of the canvas for a check that passed. */
const PASSED: Record<string, string> = {
  BALANCE: 'Opening + in − out = closing',
  SUMMARY: 'Totals match the statement’s own summary',
  CONTINUITY: 'Carries on from the previous statement',
  CONFIDENCE: 'Every line confirmed',
};

function ReadingCheck({
  review,
  onCheck,
}: {
  review: Review;
  onCheck: (state: LinesFocus['state'], lineId?: string) => void;
}) {
  const low = review.linesToCheck ?? 0;
  // With lines to check, the line below says it, so the backend's list of line numbers is left out.
  const checks = (review.statement?.readingCheck ?? []).filter((c) => !(low > 0 && c.check === 'CONFIDENCE'));
  if (checks.length === 0 && low === 0) return null;
  const item = 'flex items-center gap-2 text-[13px] font-medium';

  return (
    <div className="border-t pt-3.5">
      <p className="mb-2 text-xs font-bold tracking-wider text-muted-foreground uppercase">Reading check</p>
      <ul className="flex flex-wrap items-center gap-x-7 gap-y-2.5">
        {checks.map((check) => {
          const ok = check.ok ?? null;
          const Icon = ok ? CircleCheck : ok === false ? CircleX : CircleAlert;
          return (
            <li
              key={check.check}
              className={cn(
                item,
                ok
                  ? 'text-green-700 dark:text-green-400'
                  : ok === false
                    ? 'text-red-700 dark:text-red-300'
                    : 'text-amber-800 dark:text-amber-300',
              )}
            >
              <Icon aria-hidden="true" className="size-4 shrink-0" />
              {(ok && PASSED[check.check ?? '']) || check.detail}
            </li>
          );
        })}
        {low > 0 && (
          <li className={cn(item, 'font-semibold text-amber-800 dark:text-amber-300')}>
            <CircleAlert aria-hidden="true" className="size-4 shrink-0" />
            {low === 1 ? '1 line' : `${low} lines`} read with low confidence
            <Button
              variant="outline"
              size="sm"
              className="ml-1 text-foreground"
              onClick={() => onCheck(review.firstLineToCheck?.state ?? 'TO_REVIEW', review.firstLineToCheck?.id)}
            >
              Check it
            </Button>
          </li>
        )}
      </ul>
    </div>
  );
}

type Kind = keyof typeof KINDS;

const BARS = [
  {
    side: 'in',
    heading: 'Money in',
    order: ['INCOME', 'GROUP_MONEY', 'LOAN', 'MOVED', 'SAVED', 'SPENDING', 'NOT_SURE'] as Kind[],
    names: { INCOME: 'Income, yours', LOAN: 'Borrowed', MOVED: 'Moved from your accounts' } as Partial<Record<Kind, string>>,
  },
  {
    side: 'out',
    heading: 'Money out',
    order: ['SPENDING', 'SAVED', 'LOAN', 'GROUP_MONEY', 'MOVED', 'INCOME', 'NOT_SURE'] as Kind[],
    names: { SAVED: 'Saved and invested', LOAN: 'Loan repayments', MOVED: 'Moved to your accounts' } as Partial<Record<Kind, string>>,
  },
] as const;

function Bars({ review }: { review: Review }) {
  const currency = review.statement?.currency || 'KES';
  return (
    <section className={cn(CARD, 'flex flex-col gap-3.5 px-6 py-4')}>
      <div className="flex flex-wrap gap-x-10 gap-y-5">
        {BARS.map(({ side, heading, order, names }) => {
          const totals = (side === 'in' ? review.moneyIn : review.moneyOut) ?? [];
          const parts = order.flatMap((kind) => {
            const amount = totals.find((t) => t.kind === kind)?.amount ?? 0;
            return amount > 0 ? [{ kind, amount }] : [];
          });
          const total = (side === 'in' ? review.totalIn : review.totalOut) ?? 0;
          return (
            <div key={side} className="flex min-w-0 flex-[1_1_440px] flex-col gap-2.5">
              <h2 className="text-[15px] font-bold">
                {heading}: {currency} {formatMoney(total, { currency: false })}
              </h2>
              <div
                role="img"
                aria-label={`${heading} on this statement, by kind of money`}
                className="flex h-3.5 gap-0.5 overflow-hidden rounded bg-muted"
              >
                {parts.map(({ kind, amount }) => (
                  <span key={kind} className={KINDS[kind].swatch} style={{ flex: `${amount} 1 0` }} />
                ))}
              </div>
              <ul className="flex flex-wrap gap-x-4 gap-y-1.5">
                {parts.map(({ kind, amount }) => (
                  <li key={kind} className="inline-flex items-center gap-2 text-[13px]">
                    <span aria-hidden="true" className={cn('size-2.5 rounded-[3px]', KINDS[kind].swatch)} />
                    {names[kind] ?? KINDS[kind].label} · <strong>{formatMoney(amount, { currency: false })}</strong>
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </div>
      <p className="text-xs text-muted-foreground">
        Only Income is new money that is yours. Change what a transaction is and both bars update.
      </p>
    </section>
  );
}
