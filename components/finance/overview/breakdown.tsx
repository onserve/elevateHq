import type { IncomeRow, MonthSummary, SpendingRow } from '@/lib/api/service/overview-service';
import { cn } from '@/lib/utils';
import { amount, listed, monthName } from './format';

const WORK = { EMPLOYMENT: 'salary', GIG: 'gigs', BUSINESS: 'business' } as const;

interface Row {
  key: string;
  name: string;
  note: string;
  value: number;
}

function incomeNote({ amount: total, costs, net, straightToSavings, incomeSourceType }: IncomeRow) {
  const notes = [];
  if (straightToSavings.length) {
    const sent = straightToSavings.reduce((sum, to) => sum + to.amount, 0);
    const to = straightToSavings.map((a) => `${amount(a.amount)} straight to ${a.name ?? 'savings'}`);
    const rest = incomeSourceType ? `${amount(total - sent)} ${WORK[incomeSourceType]}` : '';
    notes.push([rest, ...to].filter(Boolean).join(', '));
  }
  if (costs) notes.push(`${amount(net)} after ${amount(costs)} of costs`);
  return notes.join('. ');
}

function spendingNote({ amount: total, accounts, work }: SpendingRow) {
  if (accounts.length) return accounts.map((a) => `${a.name ?? 'Unnamed account'} ${amount(a.amount)}`).join(' · ');
  if (!work.length) return '';
  const charged = work.reduce((sum, w) => sum + w.amount, 0);
  const names = listed(work.map((w) => w.name));
  return charged === total ? `Charged to ${names}` : `${amount(charged)} charged to ${names}`;
}

function Rows({ title, lead, label, rows, bar, empty, foot }: {
  title: string;
  lead: string;
  label: string;
  rows: Row[];
  bar: string;
  empty: string;
  foot?: string;
}) {
  const most = Math.max(0, ...rows.map((row) => row.value));
  return (
    <section aria-label={title} className="min-w-0 rounded-xl border bg-card px-6 py-5 shadow-sm">
      <h2 className="text-lg font-bold">{title}</h2>
      <p className="text-[13px] text-muted-foreground">{lead}</p>
      {rows.length ? (
        <ul aria-label={label} className="mt-4 flex flex-col gap-3">
          {rows.map((row) => (
            <li key={row.key} className="flex items-center gap-3 text-sm">
              <span className="flex min-w-0 flex-[1_1_0] flex-col">
                <span className="font-medium">{row.name}</span>
                {row.note && <span className="text-xs text-muted-foreground">{row.note}</span>}
              </span>
              <span aria-hidden="true" className="h-2 flex-[1_1_0] rounded-full bg-muted">
                <span
                  className={cn('block h-full rounded-full', bar)}
                  style={{ width: most > 0 ? `${(100 * Math.max(0, row.value)) / most}%` : 0 }}
                />
              </span>
              <span className="w-20 flex-none text-right font-semibold tabular-nums">{amount(row.value)}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-4 text-sm text-muted-foreground">{empty}</p>
      )}
      {foot && <p className="mt-4 text-[13px] text-muted-foreground">{foot}</p>}
    </section>
  );
}

/** Where the month's income came from, and where the spending went. */
export function Breakdown({ summary, income, spending }: {
  summary: MonthSummary;
  income: IncomeRow[];
  spending: SpendingRow[];
}) {
  const month = monthName(summary.month);
  const { groups, groupsNotKnown } = summary.groupMoney;
  const owner = groups.length === 1 && !groupsNotKnown.length ? `${groups[0]} members’` : 'Group members’';
  return (
    <div className="grid items-start gap-6 lg:grid-cols-2">
      <Rows
        title="Where your income came from"
        lead={`${amount(summary.earned)} in ${month}`}
        label="Income by source"
        bar="bg-emerald-600"
        empty={`Nothing came in during ${month}.`}
        foot={
          summary.groupMoneyIn > 0
            ? `${owner} ${amount(summary.groupMoneyIn)} is not here: it is the group’s money.`
            : undefined
        }
        rows={income.map((row) => ({
          key: `${row.incomeSourceId ?? ''}|${row.groupId ?? ''}|${row.category ?? ''}|${row.name}`,
          name: row.name,
          note: incomeNote(row),
          value: row.amount,
        }))}
      />
      <Rows
        title="Where it went"
        lead={`${amount(summary.spent)} spent in ${month}`}
        label="Spending by category"
        bar="bg-rose-600"
        empty={`Nothing spent in ${month}.`}
        rows={spending.map((row) => ({
          key: row.categoryId ?? row.name,
          name: row.name,
          note: spendingNote(row),
          value: row.amount,
        }))}
      />
    </div>
  );
}
