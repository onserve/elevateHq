import { Target, Upload } from 'lucide-react';
import Link from 'next/link';
import { amount, listed, monthName } from '@/components/finance/overview/format';
import { formatMoney } from '@/components/shared/money';
import { Button } from '@/components/ui/button';
import { getMoneyMap, getMonthSummary, type MonthSummary } from '@/lib/api/service/overview-service';
import { cn } from '@/lib/utils';
import { GoalsCard } from './goals-card';
import { Greeting } from './greeting';
import { GroupsCard } from './groups-card';
import { MoneyMap } from './money-map';
import { NeedsYouCard } from './needs-you-card';

const count = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

function subtitle(summary: MonthSummary) {
  const name = monthName(summary.month);
  if (!summary.accounts) return `Nothing imported for ${name}.`;
  const other = summary.otherDocuments ? ` and ${count(summary.otherDocuments, 'other document')}` : '';
  return `Your ${name} across ${count(summary.accounts, 'account')}${other}.`;
}

/** The new Dashboard. `groups` is off until the statement and groups screens are on. */
export async function DashboardOverview({ userName, groups }: { userName: string; groups: boolean }) {
  const summary = await getMonthSummary();
  const imported = summary.months.length > 0;
  // The same month as the summary, so both agree.
  const map = imported ? await getMoneyMap(summary.month) : undefined;

  const figures = [
    { label: 'Earned', value: summary.earned, bar: 'bg-emerald-600' },
    { label: 'Spent', value: summary.spent, bar: 'bg-rose-600' },
    { label: 'Saved and invested', value: summary.saved, bar: 'bg-blue-600' },
    { label: 'Group money', value: summary.groupMoneyIn, bar: 'bg-violet-600' },
  ];

  return (
    <div className="mx-auto flex min-h-full max-w-screen-xl flex-col gap-6 p-4 sm:p-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex-[1_1_320px]">
          <Greeting name={userName} />
          {imported && <p className="mt-1 text-[15px] text-muted-foreground">{subtitle(summary)}</p>}
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <Button asChild>
            <Link href="/statements">
              <Upload aria-hidden="true" />
              Upload a statement
            </Link>
          </Button>
          <Button asChild variant="outline">
            <Link href="/goals">
              <Target aria-hidden="true" />
              Create a goal
            </Link>
          </Button>
        </div>
      </div>

      <section aria-labelledby="money-map" className="rounded-xl border bg-card px-6 py-5 shadow-sm">
        <h2 id="money-map" className="text-[17px] font-bold">
          Where your money came from and where it went
        </h2>
        {map ? (
          <>
            <dl className="mt-4 flex flex-wrap gap-x-6 gap-y-5">
              {figures.map((figure) => (
                <div key={figure.label} className="flex min-w-0 flex-[1_1_180px] gap-2.5">
                  <span aria-hidden="true" className={cn('w-1 flex-none rounded-sm', figure.bar)} />
                  <div>
                    <dt className="text-[13px]">{figure.label}</dt>
                    <dd className="mt-0.5 text-[22px] leading-[30px] font-bold tabular-nums">
                      {formatMoney(figure.value)}
                    </dd>
                  </div>
                </div>
              ))}
            </dl>
            <MoneyMap map={map} />
            {(map.moved > 0 || map.borrowed > 0) && (
              <p className="mt-3 rounded-lg bg-muted px-3.5 py-2.5 text-[13px]">
                Not on the map:{' '}
                {listed(
                  [
                    map.moved > 0 && `${amount(map.moved)} you moved between your own accounts (counted once)`,
                    map.borrowed > 0 && `${amount(map.borrowed)} you borrowed (not income)`,
                  ].filter((part): part is string => !!part),
                )}
                .
              </p>
            )}
            {summary.leftOut.length > 0 && (
              <p className="mt-2 text-[13px]">
                Totals are in KES only. Left out:{' '}
                {listed(summary.leftOut.map((a) => `${a.name ?? 'An unnamed account'} (${a.currency})`))}.
              </p>
            )}
          </>
        ) : (
          <p className="mt-2 text-sm text-muted-foreground">
            Nothing imported yet. Your figures appear here once you upload a statement and import its lines.
          </p>
        )}
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <GoalsCard />
        {groups && <GroupsCard month={summary.month} />}
      </div>

      {/* Its questions and accounts are dealt with on the statement screens. */}
      {groups && <NeedsYouCard />}
    </div>
  );
}
