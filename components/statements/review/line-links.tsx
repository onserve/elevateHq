'use client';

import { day, figureRows, monthLong } from '@/components/finance/groups/group-figures';
import { formatMoney } from '@/components/shared/money';
import type { StatementLine } from '@/lib/api/service/statement-service';
import { useGroup, useGroupFiguresFor } from '@/lib/query/use-groups';
import { useLoan } from '@/lib/query/use-loans';

const LABEL = 'text-xs font-bold tracking-wider text-muted-foreground uppercase';
const amount = (n: number | undefined) => formatMoney(Math.abs(n ?? 0), { currency: false });
const signed = (n: number | undefined, direction: string | undefined) =>
  `${direction === 'CREDIT' ? '+' : '−'}${amount(n)}`;
const PAYMENT = { PAYOUT: 'Paid out', REPAYMENT: 'Repayment', CHARGE: 'Charge', UNCLEAR: 'Not sure what this is' } as const;

/** The other statement's line for the same money, then the loan or group the line belongs to. */
export function LineLinks({ line, accountName }: { line: StatementLine; accountName: string | undefined }) {
  const other = line.sameMoney?.matchedWith;
  const part = line.partOf;
  return (
    <>
      {other && (
        <section aria-label="Same money, two statements">
          <p className={`${LABEL} mb-2`}>Same money, two statements</p>
          <Side name={accountName} date={line.date} text={line.description} value={signed(line.amount, line.direction)} />
          <p aria-hidden="true" className="text-center text-sm font-bold">=</p>
          <Side name={other.accountName} date={other.date} text={other.description} value={signed(other.amount, other.direction)} />
          {line.sameMoney?.note && <p className="mt-2 text-[13px]">{line.sameMoney.note}</p>}
        </section>
      )}
      {part?.type === 'LOAN' && part.id && <LoanSteps id={part.id} />}
      {part?.type === 'GROUP' && part.id && line.date && <GroupSteps id={part.id} month={line.date.slice(0, 7)} />}
    </>
  );
}

function Side({ name, date, text, value }: { name?: string; date?: string; text?: string; value: string }) {
  return (
    <div className="rounded-lg border bg-background px-3 py-2 text-[13px]">
      <p className="text-xs text-muted-foreground">{[name && `${name} statement`, date && day(date)].filter(Boolean).join(' · ')}</p>
      <p className="flex justify-between gap-3">
        <span className="[overflow-wrap:anywhere]">{text}</span>
        <strong className="whitespace-nowrap tabular-nums">{value}</strong>
      </p>
    </div>
  );
}

function Steps({ title, steps }: { title: string; steps: { key: string; when?: string; what: string; value: string }[] }) {
  return (
    <section aria-label={title}>
      <p className={`${LABEL} mb-2`}>{title}</p>
      <ol className="flex flex-col gap-2 border-l pl-3 text-[13px]">
        {steps.map((step) => (
          <li key={step.key}>
            {step.when && <p className="text-xs text-muted-foreground">{step.when}</p>}
            <p className="flex justify-between gap-3">
              <span>{step.what}</span>
              <strong className="whitespace-nowrap tabular-nums">{step.value}</strong>
            </p>
          </li>
        ))}
      </ol>
    </section>
  );
}

const failed = (what: string) => (
  <p role="alert" className="text-[13px] text-muted-foreground">{what} could not be loaded.</p>
);

function LoanSteps({ id }: { id: string }) {
  const { data: loan, isError } = useLoan(id);
  if (!loan) return isError ? failed('This loan') : null;
  const steps = (loan.payments ?? []).map((p) => ({
    key: p.lineId!,
    when: [p.date && day(p.date), p.accountName].filter(Boolean).join(' · '),
    what: `${PAYMENT[p.type ?? 'UNCLEAR']}${p.cost ? `, ${amount(p.cost)} of it cost` : ''}${p.counted ? '' : ' (still to review)'}`,
    value: amount(p.amount),
  }));
  if (loan.owed != null) {
    steps.push({ key: 'owed', when: '', what: loan.status === 'PAID_OFF' ? 'Paid off' : 'Still owed', value: amount(loan.owed) });
  }
  return steps.length ? <Steps title="This loan" steps={steps} /> : null;
}

function GroupSteps({ id, month }: { id: string; month: string }) {
  const figures = useGroupFiguresFor(id, month);
  const group = useGroup(id);
  if (figures.isError || group.isError) return failed('The group’s figures');
  if (!figures.data || !group.data) return null;
  const rows = figureRows(figures.data, group.data.role === 'TREASURER', group.data.keptIn?.name);
  return rows.length ? (
    <Steps
      title={`${group.data.name} in ${monthLong(month)}`}
      steps={rows.map((row) => ({ key: row.label, what: row.owedNow ? `${row.label}, owed now` : row.label, value: row.value }))}
    />
  ) : null;
}
