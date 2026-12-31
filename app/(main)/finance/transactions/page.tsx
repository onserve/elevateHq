import type { Metadata } from 'next';
import Link from 'next/link';
import { monthName } from '@/components/finance/overview/format';
import { TransactionRows } from '@/components/finance/transactions/transaction-rows';
import { KINDS } from '@/components/shared/kinds';
import { Button } from '@/components/ui/button';
import { requireFeature } from '@/lib/api/service/feature-service';
import { getFinanceLines, getMonthSummary } from '@/lib/api/service/overview-service';

export const metadata: Metadata = {
  title: 'All transactions',
  description: 'Every payment behind your figures.',
};

const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;
const SELECT = 'h-11 rounded-lg border bg-background px-3 text-sm';

export default async function TransactionsPage({ searchParams }: {
  searchParams: Promise<{ month?: string; kind?: string; page?: string }>;
}) {
  await requireFeature('overview');
  const params = await searchParams;
  // Anything else in the address is left out, not sent on.
  const month = params.month && MONTH.test(params.month) ? params.month : undefined;
  const kind = params.kind && Object.hasOwn(KINDS, params.kind) ? params.kind : undefined;
  const page = /^\d{1,6}$/.test(params.page ?? '') ? Number(params.page) : 0;

  const [lines, summary] = await Promise.all([getFinanceLines({ month, kind, page }), getMonthSummary(month)]);
  const months = [...new Set([...summary.months, ...(month ? [month] : [])])].sort().reverse();
  const address = (to: number) => {
    const query = new URLSearchParams();
    if (month) query.set('month', month);
    if (kind) query.set('kind', kind);
    query.set('page', String(to));
    return `/finance/transactions?${query}`;
  };

  return (
    <div className="flex min-h-full flex-col gap-6 p-4 sm:p-8">
      <div>
        <Link href="/finance" className="text-sm font-medium underline">
          Back to Finance
        </Link>
        <h1 className="mt-2 text-3xl font-bold tracking-tight">All transactions</h1>
        <p className="mt-1 text-[15px] text-muted-foreground">
          {month || kind
            ? 'Imported statement lines only. Typed entries show with no month or kind chosen.'
            : 'Income and spending, with the entries you typed. Choose a month or kind to see other imported lines.'}
        </p>
      </div>
      <form key={`${month}|${kind}`} action="/finance/transactions" className="flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1 text-[13px]">
          Month
          <select name="month" defaultValue={month ?? ''} className={SELECT}>
            <option value="">All months</option>
            {months.map((m) => (
              <option key={m} value={m}>{`${monthName(m)} ${m.slice(0, 4)}`}</option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-[13px]">
          Kind
          <select name="kind" defaultValue={kind ?? ''} className={SELECT}>
            <option value="">{month ? 'All kinds' : 'Income and spending'}</option>
            {Object.entries(KINDS).map(([key, { label }]) => (
              <option key={key} value={key}>{label}</option>
            ))}
          </select>
        </label>
        <Button type="submit" variant="outline">Show</Button>
      </form>
      <TransactionRows lines={lines.content} />
      {lines.totalPages > 1 && (
        <nav aria-label="Pages" className="flex items-center gap-3 text-sm">
          {page > 0 && <Link href={address(page - 1)} className="font-medium underline">Newer</Link>}
          <span>Page {page + 1} of {lines.totalPages}</span>
          {page + 1 < lines.totalPages && <Link href={address(page + 1)} className="font-medium underline">Older</Link>}
        </nav>
      )}
    </div>
  );
}
