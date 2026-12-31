import { Users } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { getLoanCards, getMonthBreakdown, getMonthSummary } from '@/lib/api/service/overview-service';
import { cn } from '@/lib/utils';
import { Breakdown } from './breakdown';
import { Figures } from './figures';
import { monthName } from './format';
import { Loans } from './loans';
import { MoneyChart } from './money-chart';

const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;

/** The chosen month with the nearest month with imported lines on each side, oldest first. */
function neighbours(months: string[], chosen: string) {
  const all = [...new Set([...months, chosen])].sort();
  const at = all.indexOf(chosen);
  return all.slice(Math.max(0, at - 1), at + 2);
}

/** The new Finance page: the month's figures, chart, income, spending and loans. `children` are the group cards. */
export async function FinanceOverview({ month, groupsLink, children }: {
  month?: string;
  groupsLink: boolean;
  children?: ReactNode;
}) {
  // An address with something else in it opens the default month.
  const asked = month && MONTH.test(month) ? month : undefined;
  const summary = await getMonthSummary(asked);
  const heading = <h1 className="text-3xl font-bold tracking-tight">Finance</h1>;

  if (!summary.months.length) {
    return (
      <>
        {heading}
        <section className="flex flex-col items-start gap-3 rounded-xl border bg-card px-6 py-8 shadow-sm">
          <h2 className="text-lg font-bold">Nothing imported yet</h2>
          <p className="text-sm text-muted-foreground">
            Your figures appear here once you upload a statement and import its lines.
          </p>
          <Button asChild>
            <Link href="/statements">Upload a statement</Link>
          </Button>
          <Link href="/finance/transactions" className="text-sm font-medium underline">
            All transactions
          </Link>
        </section>
        {children}
      </>
    );
  }

  // The same month as the summary, so both agree when the address had none.
  const [breakdown, loans] = await Promise.all([getMonthBreakdown(summary.month), getLoanCards(summary.month)]);
  const shown = neighbours(summary.months, summary.month);
  const otherYears = new Set(shown.map((m) => m.slice(0, 4))).size > 1;
  const name = monthName(summary.month);

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex-[1_1_320px]">
          {heading}
          <p className="mt-1 text-[15px] text-muted-foreground">
            {summary.accounts
              ? `${name} across ${summary.accounts} ${summary.accounts === 1 ? 'account' : 'accounts'}, sorted into your money cycles.`
              : `Nothing imported for ${name}.`}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <nav aria-label="Month" className="flex rounded-lg bg-muted p-1">
            {shown.map((m) => (
              <Link
                key={m}
                href={`/finance?month=${m}`}
                aria-current={m === summary.month ? 'page' : undefined}
                className={cn(
                  'inline-flex min-h-9 items-center rounded-md px-3 text-sm font-medium',
                  m === summary.month && 'bg-background font-semibold shadow-sm',
                )}
              >
                {monthName(m)}
                {otherYears && ` ${m.slice(0, 4)}`}
              </Link>
            ))}
          </nav>
          <Button asChild variant="outline">
            <Link href="/finance/transactions">All transactions</Link>
          </Button>
          {groupsLink && (
            <Button asChild variant="outline">
              <Link href="/finance/groups">
                <Users aria-hidden="true" />
                Groups and categories
              </Link>
            </Button>
          )}
        </div>
      </div>
      <Figures summary={summary} income={breakdown.income} />
      <MoneyChart key={summary.month} series={breakdown.series} />
      <Breakdown summary={summary} income={breakdown.income} spending={breakdown.spending} />
      {children}
      <Loans cards={loans} describeLink={groupsLink} />
    </>
  );
}
