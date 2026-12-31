import { ArrowLeftRight } from 'lucide-react';
import Link from 'next/link';
import { formatMoney } from '@/components/shared/money';
import type { IncomeRow, MonthSummary } from '@/lib/api/service/overview-service';
import { cn } from '@/lib/utils';
import { amount, capital, listed, monthName } from './format';

const WORK = { EMPLOYMENT: 'salary', GIG: 'gigs', BUSINESS: 'business' } as const;

/** Where the earned money came from, e.g. "Salary, gigs and dividends". */
function sources(rows: IncomeRow[]) {
  const words = rows
    .filter((row) => row.amount > 0)
    .map((row) =>
      row.incomeSourceType ? WORK[row.incomeSourceType] : row.groupId ? 'groups' : (row.category ?? row.name).toLowerCase(),
    );
  return words.length ? capital(listed([...new Set(words)])) : 'Nothing came in';
}

/** What is owed today, whichever month is shown. A loan with no known amount is never counted as zero. */
function owed({ amount: total, loans, loansNotKnown }: MonthSummary['owed']) {
  const count = (n: number) => `${n} ${n === 1 ? 'loan' : 'loans'}`;
  if (!loans && !loansNotKnown) return { value: '—', note: 'No loans recorded as owing now' };
  const notes = [];
  if (loans) notes.push(`On ${count(loans)}`);
  if (loansNotKnown) notes.push(`${count(loansNotKnown)} not known`);
  return { value: loans ? formatMoney(total) : 'Not known', note: `${notes.join(', ')}, as of now` };
}

function groupMoney({ amount: held, groups, groupsNotKnown }: MonthSummary['groupMoney']) {
  if (!groups.length && !groupsNotKnown.length) return { value: formatMoney(0), note: 'You look after no group’s money' };
  const notes = [];
  if (groups.length) notes.push(`${listed(groups)}’s, not yours`);
  if (groupsNotKnown.length) notes.push(`Not known for ${listed(groupsNotKnown)}`);
  return { value: held == null ? 'Not known' : formatMoney(held), note: notes.join('. ') };
}

export function Figures({ summary, income }: { summary: MonthSummary; income: IncomeRow[] }) {
  const { averageSpent, borrowed, moved, linesToReview, notSure, leftOut, savingsPaidBack } = summary;
  const group = groupMoney(summary.groupMoney);
  const debt = owed(summary.owed);
  const figures = [
    { label: 'Earned', value: formatMoney(summary.earned), note: sources(income), bar: 'bg-emerald-600' },
    {
      label: 'Spent',
      value: formatMoney(summary.spent),
      note: averageSpent && averageSpent.months > 1 ? `${averageSpent.months}-month average ${amount(averageSpent.amount)}` : '',
      bar: 'bg-rose-600',
    },
    {
      label: 'Saved and invested',
      value: formatMoney(summary.saved),
      note: savingsPaidBack > 0 ? `${amount(savingsPaidBack)} of savings paid back` : 'Money you put aside',
      bar: 'bg-blue-600',
    },
    { label: 'You owe', value: debt.value, note: debt.note, bar: 'bg-orange-600' },
    { label: 'Group money you look after', value: group.value, note: group.note, bar: 'bg-violet-600' },
  ];

  return (
    <section aria-label={`${monthName(summary.month)} figures`} className="rounded-xl border bg-card px-6 py-5 shadow-sm">
      <dl className="flex flex-wrap gap-x-6 gap-y-5">
        {figures.map((figure) => (
          <div key={figure.label} className="flex min-w-0 flex-[1_1_180px] gap-2.5">
            <span aria-hidden="true" className={cn('w-1 flex-none rounded-sm', figure.bar)} />
            <div className="min-w-0">
              <dt className="text-[13px]">{figure.label}</dt>
              <dd className="mt-0.5 text-[22px] leading-[30px] font-bold tabular-nums">{figure.value}</dd>
              <dd className="text-xs text-muted-foreground">{figure.note}</dd>
            </div>
          </div>
        ))}
      </dl>
      {(moved > 0 || borrowed > 0) && (
        <p className="mt-4 flex items-center gap-2 rounded-lg bg-muted px-3.5 py-2.5 text-[13px]">
          <ArrowLeftRight aria-hidden="true" className="size-4 flex-none text-muted-foreground" />
          <span>
            Not counted as earned or spent:{' '}
            {moved > 0 && (
              <>
                <strong>{amount(moved)}</strong> moved between your accounts
              </>
            )}
            {moved > 0 && borrowed > 0 && ' and '}
            {borrowed > 0 && (
              <>
                <strong>{amount(borrowed)}</strong> you borrowed
              </>
            )}
            .
          </span>
        </p>
      )}
      {linesToReview > 0 && (
        <p className="mt-2 text-[13px]">
          {linesToReview} {linesToReview === 1 ? 'line is' : 'lines are'} still to review and not counted.{' '}
          <Link href="/statements" className="font-semibold underline">
            Review in Statements
          </Link>
        </p>
      )}
      {notSure.lines > 0 && (
        <p className="mt-2 text-[13px]">
          Not sure yet, so in no figure: {amount(notSure.in)} in and {amount(notSure.out)} out.
        </p>
      )}
      {leftOut.length > 0 && (
        <p className="mt-2 text-[13px]">
          Totals are in KES only. Left out: {listed(leftOut.map((a) => `${a.name ?? 'An unnamed account'} (${a.currency})`))}.
        </p>
      )}
    </section>
  );
}
