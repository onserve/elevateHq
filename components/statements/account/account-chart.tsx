'use client';

import { useState } from 'react';
import { KINDS, type MoneyKind } from '@/components/shared/kinds';
import { formatMoney } from '@/components/shared/money';
import type { AccountPage } from '@/lib/api/service/account-service';
import type { Schema } from '@/lib/api/types';
import { cn } from '@/lib/utils';
import { periodTitle } from '../format';

type Money = Schema<'AccountStatementMoney'>;

const SIDES = [
  { label: 'Money in', order: ['INCOME', 'GROUP_MONEY', 'LOAN', 'MOVED', 'SAVED', 'SPENDING', 'NOT_SURE'] as MoneyKind[] },
  { label: 'Money out', order: ['SPENDING', 'SAVED', 'LOAN', 'GROUP_MONEY', 'MOVED', 'INCOME', 'NOT_SURE'] as MoneyKind[] },
];

const STRIPES =
  'bg-[repeating-linear-gradient(135deg,#cfcbcc_0_4px,#efeeee_4px_8px)] dark:bg-[repeating-linear-gradient(135deg,#737373_0_4px,#404040_4px_8px)]';

function side(money: Money, index: number, showMoved: boolean) {
  const totals = (index === 0 ? money.moneyIn : money.moneyOut) ?? [];
  const parts = SIDES[index].order.flatMap((kind) => {
    const amount = totals.find((t) => t.kind === kind)?.amount ?? 0;
    return amount > 0 ? [{ kind, amount }] : [];
  });
  const review = (index === 0 ? money.toReviewIn : money.toReviewOut) ?? 0;
  const moved = showMoved ? 0 : (parts.find((p) => p.kind === 'MOVED')?.amount ?? 0);
  const total = ((index === 0 ? money.totalIn : money.totalOut) ?? 0) - moved;
  return { parts: parts.filter((p) => showMoved || p.kind !== 'MOVED'), review, total };
}

/** Money in and out, statement by statement, the oldest first. */
export function AccountChart({ page }: { page: AccountPage }) {
  const [showMoved, setShowMoved] = useState(true);
  const currency = page.account?.currency || 'KES';
  const amount = (value: number) => formatMoney(value, { currency: false });
  const rows = [...(page.account?.statements ?? [])].reverse().flatMap((statement) => {
    const money = page.money?.find((m) => m.statementId === statement.id);
    if (!money) return [];
    const sides = SIDES.map((s, i) => ({ label: s.label, ...side(money, i, showMoved) }));
    // A statement still being read has nothing to draw.
    if (!money.lines) return [];
    return [{ id: statement.id, name: periodTitle(statement) ?? statement.filename ?? 'Statement', sides }];
  });
  if (!rows.length) return null;
  const max = Math.max(1, ...rows.flatMap((r) => r.sides.map((s) => s.total)));
  const present = new Set(rows.flatMap((r) => r.sides.flatMap((s) => s.parts.map((p) => p.kind))));
  const legend = (Object.keys(KINDS) as MoneyKind[]).filter((kind) => present.has(kind));
  const striped = rows.some((r) => r.sides.some((s) => s.review > 0));

  return (
    <section aria-label="Money in and out" className="flex flex-col gap-4 rounded-xl border bg-card px-6 py-5 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold">Money in and out, statement by statement</h2>
          <p className="mt-0.5 text-[13px] text-muted-foreground">
            Split by what each line is. Striped lines are still to review.
          </p>
        </div>
        <label className="inline-flex min-h-11 cursor-pointer items-center gap-2.5 text-[13px] font-medium">
          <input
            type="checkbox"
            className="size-[18px] accent-[#005d2d]"
            checked={showMoved}
            onChange={(event) => setShowMoved(event.target.checked)}
          />
          Show money moved between your accounts
        </label>
      </div>
      <div className="flex flex-col gap-4">
        {rows.map((row) => (
          <div key={row.id} className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
            <p className="flex-[0_0_130px] text-sm font-bold">{row.name}</p>
            <div className="flex min-w-0 flex-[1_1_420px] flex-col gap-1.5">
              {row.sides.map(({ label, parts, review, total }) => {
                const words = parts.map((p) => `${KINDS[p.kind].label} ${amount(p.amount)}`);
                if (review > 0) words.push(`to review ${amount(review)}`);
                return (
                  <div key={label} className="flex items-center gap-3">
                    <span className="flex-[0_0_76px] text-xs">{label}</span>
                    <span
                      role="img"
                      aria-label={`${row.name}, ${label.toLowerCase()}: ${currency} ${amount(total)}.${words.length ? ` ${words.join(', ')}.` : ''}`}
                      className="flex h-[18px] min-w-0 flex-1 gap-0.5"
                    >
                      {parts.map((p) => (
                        <span
                          key={p.kind}
                          className={cn('rounded-[3px]', KINDS[p.kind].swatch)}
                          style={{ width: `${(p.amount / max) * 100}%` }}
                        />
                      ))}
                      {review > 0 && (
                        <span className={cn('rounded-[3px]', STRIPES)} style={{ width: `${(review / max) * 100}%` }} />
                      )}
                    </span>
                    <span className="flex-[0_0_120px] text-right text-[13px] font-semibold whitespace-nowrap tabular-nums">
                      {currency} {amount(total)}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>
      <ul className="flex flex-wrap gap-x-4 gap-y-1.5 border-t pt-3">
        {legend.map((kind) => (
          <li key={kind} className="inline-flex items-center gap-2 text-[13px]">
            <span aria-hidden="true" className={cn('size-3 rounded-[3px]', KINDS[kind].swatch)} />
            {KINDS[kind].label}
          </li>
        ))}
        {striped && (
          <li className="inline-flex items-center gap-2 text-[13px]">
            <span aria-hidden="true" className={cn('size-3 rounded-[3px]', STRIPES)} />
            To review, not counted yet
          </li>
        )}
      </ul>
      <p className="text-xs text-muted-foreground">
        {showMoved
          ? 'Moved is money between your own accounts. It shows here, and Finance counts it once.'
          : 'Money moved between your own accounts is hidden. What is left came from, or went to, the outside world.'}
      </p>
    </section>
  );
}
