'use client';

import Link from 'next/link';
import { useFeatures } from '@/components/providers/features-provider';
import { formatMoney } from '@/components/shared/money';
import { Button } from '@/components/ui/button';
import type { AccountFindings } from '@/lib/api/service/account-service';
import { useAccountFindings, useAccounts } from '@/lib/query/use-accounts';

const CHARGED = {
  SENDING: 'sends to people',
  PAY_BILL: 'pay bills',
  BUY_GOODS: 'buy goods',
  WITHDRAWAL: 'withdrawals',
  OTHER: 'other charges',
} as const;
const COUNTS = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine'];

const and = (list: string[]) => (list.length < 2 ? list.join('') : `${list.slice(0, -1).join(', ')} and ${list.at(-1)}`);
const nth = (n: number) => `${n}${n % 10 === 1 && n !== 11 ? 'st' : n % 10 === 2 && n !== 12 ? 'nd' : n % 10 === 3 && n !== 13 ? 'rd' : 'th'}`;
const sinceMonth = (iso: string) =>
  new Intl.DateTimeFormat('en-GB', { month: 'long', timeZone: 'UTC' }).format(new Date(`${iso}T00:00:00Z`));

function found({ charges, fromOwnAccounts, repeating = [], since, currency = 'KES' }: AccountFindings) {
  const money = (n: number | undefined) => `${currency} ${formatMoney(n ?? 0, { currency: false })}`;
  const items: { title: string; text: string; charges?: boolean; link?: { href: string; label: string } }[] = [];
  if (charges?.amount) {
    const most = [...(charges.by ?? [])].sort((a, b) => (b.amount ?? 0) - (a.amount ?? 0)).slice(0, 2);
    items.push({
      charges: true,
      title: `${money(charges.amount)} in charges${since ? ` since ${sinceMonth(since)}` : ''}`,
      text: most.length ? `Most of it on ${and(most.map((m) => CHARGED[m.what ?? 'OTHER']))}.` : '',
    });
  }
  if (fromOwnAccounts?.amount) {
    const from = (fromOwnAccounts.accounts ?? []).map((a) =>
      a.numberLast4 && !a.name?.includes(a.numberLast4) ? `${a.name} ••${a.numberLast4}` : (a.name ?? 'another account'),
    );
    items.push({
      title: `${money(fromOwnAccounts.amount)} came in from your own accounts`,
      text: `${from.length ? `From ${and(from)}. ` : ''}Matched on both statements and counted once.`,
    });
  }
  if (repeating.length) {
    const list = repeating.map((r) =>
      r.when === 'AFTER_COLLECTING'
        ? `${r.partOf?.name ?? ''} money sent to ${r.to} after each collection`.trim()
        : `${r.partOf?.name ?? r.category ?? 'A payment'} to ${r.to}${r.dayOfMonth ? ` on the ${nth(r.dayOfMonth)}` : ''}`,
    );
    const n = repeating.length;
    items.push({
      title: `${COUNTS[n] ?? n} ${n === 1 ? 'payment repeats' : 'payments repeat'} every month`,
      text: `${and(list)}.`,
      link: { href: '/finance/groups', label: 'See the rules learnt' },
    });
  }
  return items;
}

/** Opens Statements with this account and one other ticked: a fintech when there is one. */
function CompareCharges({ accountId }: { accountId: string }) {
  const { data } = useAccounts();
  const accounts = (data?.groups ?? []).flatMap((group) =>
    (group.accounts ?? []).map((account) => ({ ...account, type: group.type })),
  );
  const currency = accounts.find((a) => a.id === accountId)?.currency ?? 'KES';
  const others = accounts.filter((a) => a.id && a.id !== accountId && (a.currency ?? 'KES') === currency);
  const other = others.find((a) => a.type === 'FINTECH') ?? others[0];
  if (!other) return null;
  return (
    <Link className="text-[13px] font-semibold underline" href={`/statements?compare=${accountId},${other.id}`}>
      Compare charges with {other.displayName}
    </Link>
  );
}

export function FoundAcross({ accountId }: { accountId: string }) {
  const { data, isPending, isError, refetch } = useAccountFindings(accountId);
  const { overview } = useFeatures();
  if (isPending) return null;
  const items = data ? found(data) : [];
  const waiting = data?.linesToReview ?? 0;
  if (!isError && !items.length) return null;

  return (
    <section aria-label="Found across these statements" className="flex flex-col gap-3 rounded-xl border bg-card p-6 shadow-sm">
      <h2 className="text-[17px] font-bold">Found across these statements</h2>
      {!data ? (
        <div className="flex items-center gap-3">
          <p role="alert" className="text-sm">These findings could not be loaded.</p>
          <Button variant="outline" size="sm" onClick={() => refetch()}>Try again</Button>
        </div>
      ) : (
        <ul className="flex flex-col divide-y">
          {items.map((item) => (
            <li key={item.title} className="py-2.5 first:pt-0 last:pb-0">
              <p className="text-sm font-bold">{item.title}</p>
              {item.text && <p className="text-[13px] text-muted-foreground">{item.text}</p>}
              {item.charges && overview && <CompareCharges accountId={accountId} />}
              {item.link && (
                <Link className="text-[13px] font-semibold underline" href={item.link.href}>
                  {item.link.label}
                </Link>
              )}
            </li>
          ))}
        </ul>
      )}
      {waiting > 0 && (
        <p className="text-xs text-muted-foreground">
          {waiting === 1 ? '1 line is' : `${waiting} lines are`} still to review, so not counted here.
        </p>
      )}
    </section>
  );
}
