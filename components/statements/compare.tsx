'use client';

import { ArrowLeftRight } from 'lucide-react';
import { useState } from 'react';
import { amount, listed, monthName } from '@/components/finance/overview/format';
import { LoadingState } from '@/components/shared/loading-state';
import { Button } from '@/components/ui/button';
import type { Account } from '@/lib/api/service/account-service';
import type { Comparison } from '@/lib/api/service/compare-service';
import { useComparison } from '@/lib/query/use-accounts';

type Props = { picked: Account[]; open: boolean; onOpen: () => void; onClear: () => void };

/** The bar's three states, and the figures under it once asked for. */
export function CompareBar({ picked, open, onOpen, onClear }: Props) {
  if (picked.length < 2) {
    return (
      <p
        className={
          picked.length
            ? 'flex min-h-16 items-center gap-2.5 rounded-[10px] border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm dark:border-emerald-800 dark:bg-emerald-950'
            : 'flex min-h-16 items-center gap-2.5 rounded-[10px] border border-dashed px-4 py-3 text-sm text-muted-foreground'
        }
      >
        <ArrowLeftRight aria-hidden="true" className="size-[18px] shrink-0" />
        {picked.length ? (
          `Pick one more account to compare with ${picked[0].displayName}.`
        ) : (
          <span>
            Tick <strong>Compare</strong> on two or more accounts, for example Sare and your bank, to see how they
            differ, fees included.
          </span>
        )}
      </p>
    );
  }
  return (
    <div className="flex flex-col gap-3">
      <div className="flex min-h-16 flex-wrap items-center justify-between gap-3 rounded-[10px] bg-[#0e080a] py-2.5 pr-2.5 pl-4 text-white">
        <p className="flex items-center gap-2.5 text-sm font-medium">
          <ArrowLeftRight aria-hidden="true" className="size-[18px] shrink-0" />
          Comparing {listed(picked.map((account) => account.displayName ?? 'an account'))}
        </p>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" className="border-white/40 bg-transparent text-white hover:bg-white/10 hover:text-white" onClick={onClear}>
            Clear
          </Button>
          {!open && (
            <Button className="bg-white text-[#0e080a] hover:bg-white/90" onClick={onOpen}>
              See fees and differences
            </Button>
          )}
        </div>
      </div>
      {open && <Figures ids={picked.map((account) => account.id!)} />}
    </div>
  );
}

function Figures({ ids }: { ids: string[] }) {
  const [month, setMonth] = useState<string>();
  const { data, isPending, isError, refetch } = useComparison(ids, month);

  if (isPending) return <LoadingState label="Comparing the accounts…" />;
  if (isError || !data.ok) {
    return (
      <div role="alert" className="flex flex-wrap items-center gap-3 rounded-xl border p-4 text-sm">
        {data && !data.ok && data.status === 404
          ? 'One of these accounts was not found. Clear and pick again.'
          : ((data && !data.ok && data.message) || 'The comparison could not be loaded.')}
        <Button variant="outline" onClick={() => refetch()}>
          Try again
        </Button>
      </div>
    );
  }
  return <Table comparison={data.data} onMonth={setMonth} />;
}

const day = (iso: string) =>
  new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(
    new Date(iso),
  );
const label = (month: string) => `${monthName(month)} ${month.slice(0, 4)}`;

function Table({ comparison, onMonth }: { comparison: Comparison; onMonth: (month: string) => void }) {
  const { accounts, spending, month, months, currency } = comparison;
  const name = (a: Comparison['accounts'][number]) =>
    a.numberLast4 && !a.name.includes(a.numberLast4) ? `${a.name} ••${a.numberLast4}` : a.name;
  const options = months.includes(month) ? months : [month, ...months];
  // With nothing imported, a zero would read as a fact about the account.
  const known = (i: number, value: number) => (accounts[i].importedLines ? amount(value) : '—');
  const rows: [string, (i: number) => React.ReactNode][] = [
    ['Came in', (i) => known(i, accounts[i].in)],
    ['Went out', (i) => known(i, accounts[i].out)],
    [
      'Closing balance',
      (i) => {
        const { closingBalance, closingBalanceOn } = accounts[i];
        if (closingBalance == null) return '—';
        return (
          <>
            {amount(closingBalance)}
            {closingBalanceOn && <span className="block text-xs text-muted-foreground">on {day(closingBalanceOn)}</span>}
          </>
        );
      },
    ],
    [
      'Fees',
      (i) => {
        const { amount: fees, charges } = accounts[i].fees;
        if (!accounts[i].importedLines) return '—';
        return (
          <>
            {amount(fees)}
            <span className="block text-xs text-muted-foreground">
              {charges} {charges === 1 ? 'charge' : 'charges'}
            </span>
          </>
        );
      },
    ],
    ['Spent', (i) => known(i, accounts[i].spent)],
  ];
  const notes = accounts.flatMap((a) => [
    ...(a.importedLines ? [] : [`${name(a)} has nothing imported for ${label(month)}.`]),
    ...(a.linesToReview
      ? [`${name(a)}: ${a.linesToReview} ${a.linesToReview === 1 ? 'line' : 'lines'} still to review, so not counted.`]
      : []),
    ...(a.linesInOtherCurrency
      ? [
          `${name(a)}: ${a.linesInOtherCurrency} ${a.linesInOtherCurrency === 1 ? 'line' : 'lines'} in another currency, so not counted.`,
        ]
      : []),
  ]);
  const cell = 'px-3 py-2 text-right align-top tabular-nums';

  return (
    <section aria-label="Fees and differences" className="flex flex-col gap-3 rounded-xl border bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-base font-semibold">Fees and differences</h2>
        <label className="flex items-center gap-2 text-sm">
          Month
          <select
            className="h-9 rounded-md border bg-background px-2"
            value={month}
            onChange={(event) => onMonth(event.target.value)}
          >
            {options.map((option) => (
              <option key={option} value={option}>
                {label(option)}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <caption className="sr-only">
            {label(month)}, amounts in {currency}
          </caption>
          <thead>
            <tr className="border-b">
              <th scope="col" className="px-3 py-2 text-left text-xs font-normal text-muted-foreground">
                {currency}
              </th>
              {accounts.map((a) => (
                <th key={a.accountId} scope="col" className={cell}>
                  {name(a)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y">
            {rows.map(([title, value]) => (
              <tr key={title}>
                <th scope="row" className="px-3 py-2 text-left font-medium">
                  {title}
                </th>
                {accounts.map((a, i) => (
                  <td key={a.accountId} className={cell}>
                    {value(i)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
          {spending.length > 0 && (
            <tbody className="divide-y border-t">
              <tr>
                <th scope="colgroup" colSpan={accounts.length + 1} className="px-3 pt-4 pb-2 text-left font-semibold">
                  Spending by category
                </th>
              </tr>
              {spending.map((row) => (
                <tr key={row.categoryId ?? row.name}>
                  <th scope="row" className="px-3 py-2 text-left font-medium">
                    {row.name}
                  </th>
                  {accounts.map((a, i) => (
                    <td key={a.accountId} className={cell}>
                      {known(i, row.amounts[i] ?? 0)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          )}
        </table>
      </div>
      {notes.length > 0 && (
        <ul className="text-xs text-muted-foreground">
          {notes.map((note) => (
            <li key={note}>{note}</li>
          ))}
        </ul>
      )}
    </section>
  );
}
