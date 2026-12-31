'use client';

import { ArrowLeftRight } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import type { MonthTotals } from '@/lib/api/service/overview-service';
import { amount, listed, monthName, monthShort } from './format';

const HEIGHT = 240;
const TOP = 24;
const BAR = 22;

/** Three or so round steps that reach the largest value. */
function scale(largest: number) {
  const rough = Math.max(largest, 3) / 3;
  const unit = 10 ** Math.floor(Math.log10(rough));
  const step = unit * ([1, 2, 5, 10].find((n) => n * unit >= rough) ?? 10);
  const max = step * Math.max(1, Math.ceil(largest / step));
  return { max, steps: Array.from({ length: Math.round(max / step) + 1 }, (_, i) => i * step) };
}

const short = (value: number) => (value >= 1_000_000 ? `${value / 1_000_000}m` : value >= 1000 ? `${value / 1000}k` : `${value}`);

/** What really came in and went out, the six months to the chosen one (the last in the series). */
export function MoneyChart({ series }: { series: MonthTotals[] }) {
  const [raw, setRaw] = useState(false);
  const chosen = series[series.length - 1];
  if (!chosen) return null;

  const { max, steps } = scale(
    Math.max(0, ...series.flatMap((m) => [m.earned, m.spent, raw ? m.statementsAddUpTo : 0])),
  );
  const size = (value: number) => (Math.max(0, value) / max) * HEIGHT;
  const y = (value: number) => TOP + HEIGHT - size(value);
  const words = (pick: (m: MonthTotals) => number) =>
    series.map((m) => (m.imported ? amount(pick(m)) : 'no statements')).join(', ');
  const label =
    `Bar chart, ${monthName(series[0].month)} to ${monthName(chosen.month)}. ` +
    `Really came in: ${words((m) => m.earned)}. Spent: ${words((m) => m.spent)}.` +
    (raw ? ` Statements add up to: ${words((m) => m.statementsAddUpTo)}.` : '');
  const includes = [
    series.some((m) => m.moved > 0) && 'moves between your accounts',
    series.some((m) => m.groupMoneyIn > 0) && 'group money',
  ].filter((part): part is string => !!part);

  return (
    <section aria-labelledby="money-chart" className="rounded-xl border bg-card px-6 py-5 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-[1_1_320px]">
          <h2 id="money-chart" className="text-[17px] font-bold">
            What really came in and went out
          </h2>
          <p className="mt-0.5 text-[13px] text-muted-foreground">
            Last 6 months. Moves between your accounts, group money and loans are left out.
          </p>
        </div>
        <Button type="button" variant="outline" aria-pressed={raw} onClick={() => setRaw(!raw)}>
          <ArrowLeftRight aria-hidden="true" />
          {raw ? 'Hide what statements add up to' : 'Show what statements add up to'}
        </Button>
      </div>
      <ul className="mt-4 flex flex-wrap gap-x-4 gap-y-1.5 text-[13px]">
        <li className="inline-flex items-center gap-2">
          <span aria-hidden="true" className="size-3 rounded-[3px] bg-emerald-600" />
          Really came in
        </li>
        <li className="inline-flex items-center gap-2">
          <span aria-hidden="true" className="size-3 rounded-[3px] bg-rose-600" />
          Spent
        </li>
      </ul>
      {raw && (
        <p className="mt-2 flex items-center gap-2 text-[13px]">
          <span aria-hidden="true" className="size-3 flex-none rounded-[3px] border-2 border-dashed border-muted-foreground" />
          <span>
            What your statements add up to.
            {includes.length > 0 && ` It includes ${listed(includes)}.`}
            {chosen.borrowed > 0 && ` ${monthName(chosen.month)} also has ${amount(chosen.borrowed)} borrowed.`}
          </span>
        </p>
      )}
      <div className="mt-4 flex">
        <svg aria-hidden="true" width="40" height={TOP + HEIGHT + 1} className="flex-none overflow-visible">
          {steps.map((step) => (
            <text key={step} x="0" y={y(step) + 4} className="fill-muted-foreground text-[11px]">
              {short(step)}
            </text>
          ))}
        </svg>
        <div className="min-w-0 flex-1">
          <svg role="img" aria-label={label} width="100%" height={TOP + HEIGHT + 1} className="overflow-visible">
            {steps.map((step) => (
              <line key={step} x1="0" x2="100%" y1={y(step)} y2={y(step)} className="stroke-border" />
            ))}
            {series.map((m, i) => (
              <svg key={m.month} x={`${((i + 0.5) / series.length) * 100}%`} overflow="visible">
                {m.imported && (
                  <>
                    {raw && (
                      <rect
                        x={-BAR - 5}
                        y={y(m.statementsAddUpTo)}
                        width={BAR + 6}
                        height={size(m.statementsAddUpTo)}
                        className="fill-none stroke-muted-foreground stroke-2 [stroke-dasharray:4_3]"
                      />
                    )}
                    <rect x={-BAR - 2} y={y(m.earned)} width={BAR} height={size(m.earned)} rx="3" className="fill-emerald-600" />
                    <rect x={2} y={y(m.spent)} width={BAR} height={size(m.spent)} rx="3" className="fill-rose-600" />
                    {i === series.length - 1 && (
                      <g className="fill-foreground text-xs font-bold">
                        <text x={-2} y={y(raw ? m.statementsAddUpTo : m.earned) - 6} textAnchor="end">
                          {amount(raw ? m.statementsAddUpTo : m.earned)}
                        </text>
                        <text x={2} y={y(m.spent) - 6}>
                          {amount(m.spent)}
                        </text>
                      </g>
                    )}
                  </>
                )}
              </svg>
            ))}
          </svg>
          <div aria-hidden="true" className="mt-2 flex">
            {series.map((m) => (
              <span key={m.month} className="flex-1 text-center text-[13px]">
                {monthShort(m.month)}
              </span>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
