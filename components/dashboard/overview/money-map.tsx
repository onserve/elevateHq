import { amount, listed, monthName } from '@/components/finance/overview/format';
import type { MoneyMapBand, MoneyMapData } from '@/lib/api/service/overview-service';

const WORK = { EMPLOYMENT: 'Employment', GIG: 'Side gigs', BUSINESS: 'Business' } as const;

export function bandName(band: MoneyMapBand): string {
  const group = band.name ?? 'Group';
  switch (band.kind) {
    case 'INCOME':
      return band.name ?? (band.incomeSourceType ? WORK[band.incomeSourceType] : (band.category ?? 'Other income'));
    case 'SAVINGS_PAID_BACK':
      return 'Savings paid back';
    case 'REFUNDS':
      return 'Refunds';
    case 'FROM_BALANCE':
      return 'From your balance';
    case 'SPENT':
      return 'Spent';
    case 'SAVED':
      return 'Saved and invested';
    case 'LOAN_REPAYMENTS':
      return 'Loan repayments';
    case 'STILL_IN_ACCOUNTS':
      return 'Still in your accounts';
    case 'GROUP_MEMBERS':
      return `${group} members`;
    case 'GROUP_FROM_POT':
      return `From the ${group} pot`;
    case 'GROUP_WENT_OUT':
      return `Paid out by ${group}`;
    case 'GROUP_TO_POT':
      return `${group} pot${band.keptIn ? `, in ${band.keptIn}` : ''}`;
  }
}

const COLOUR: Record<MoneyMapBand['kind'], string> = {
  INCOME: 'text-emerald-600',
  SAVINGS_PAID_BACK: 'text-blue-600',
  REFUNDS: 'text-emerald-600',
  FROM_BALANCE: 'text-slate-500',
  SPENT: 'text-rose-600',
  SAVED: 'text-blue-600',
  LOAN_REPAYMENTS: 'text-orange-600',
  STILL_IN_ACCOUNTS: 'text-slate-500',
  GROUP_MEMBERS: 'text-violet-600',
  GROUP_FROM_POT: 'text-violet-600',
  GROUP_WENT_OUT: 'text-violet-600',
  GROUP_TO_POT: 'text-violet-600',
};

const HEIGHT = 320;
const GAP = 16;
/** Room for a band's two lines of text, however thin it is. */
const SLOT = 38;

/** Where each band of one side sits, top to bottom. */
function place(bands: MoneyMapBand[], scale: number) {
  let top = 0;
  return bands.map((band) => {
    const size = Math.max(2, band.amount * scale);
    const slot = Math.max(SLOT, size);
    const y = top + (slot - size) / 2;
    top += slot + GAP;
    return { band, y, size };
  });
}

/** Money in from the left, through "yours" and "group money", to where it went on the right. */
export function MoneyMap({ map }: { map: MoneyMapData }) {
  const sides = [
    { title: 'Yours', flows: map.yours, colour: 'text-emerald-700' },
    { title: 'Group money', flows: map.groupMoney, colour: 'text-violet-600' },
  ].filter((side) => side.flows.from.length || side.flows.to.length);
  if (!sides.length) return <p className="mt-4 text-sm">No money came in or went out in {monthName(map.month)}.</p>;

  const scale = HEIGHT / Math.max(1, sides.reduce((sum, side) => sum + side.flows.total, 0));
  const left = place(sides.flatMap((side) => side.flows.from), scale);
  const right = place(sides.flatMap((side) => side.flows.to), scale);

  // The middle columns, each with its name above.
  let top = 0;
  const middle = sides.map((side) => {
    const size = Math.max(2, side.flows.total * scale);
    const node = { ...side, y: top + 40, size };
    top += 40 + size + GAP;
    return node;
  });

  // A ribbon leaves its place in one column and arrives at its place in the next.
  const ribbons = middle.flatMap((node) => {
    const link = (placed: typeof left, bands: MoneyMapBand[], into: boolean) => {
      let at = node.y;
      return bands.map((band) => {
        const end = placed.find((p) => p.band === band)!;
        const width = Math.max(2, band.amount * scale);
        const mid = at + width / 2;
        at += width;
        const far = end.y + end.size / 2;
        const d = into
          ? `M214 ${far}C387 ${far} 387 ${mid} 560 ${mid}`
          : `M574 ${mid}C737 ${mid} 737 ${far} 900 ${far}`;
        return { d, width, band };
      });
    };
    return [...link(left, node.flows.from, true), ...link(right, node.flows.to, false)];
  });

  const bottom = Math.max(top, ...[...left, ...right].map((p) => p.y + p.size + SLOT / 2));
  const words = (bands: MoneyMapBand[]) => listed(bands.map((b) => `${bandName(b)} ${amount(b.amount)}`));
  const label =
    `Money map for ${monthName(map.month)}. ` +
    sides.map((s) => `${s.title} ${amount(s.flows.total)}: in from ${words(s.flows.from)}; to ${words(s.flows.to)}.`).join(' ');

  return (
    <div className="mt-4 overflow-x-auto">
      <svg role="img" aria-label={label} viewBox={`-20 -10 1160 ${bottom + 20}`} className="w-full min-w-[640px]">
        {ribbons.map((r, i) => (
          <path key={i} d={r.d} fill="none" stroke="currentColor" strokeWidth={r.width} className={`${COLOUR[r.band.kind]} opacity-25`} />
        ))}
        {[
          { placed: left, x: 200, text: 190, anchor: 'end' as const },
          { placed: right, x: 900, text: 924, anchor: 'start' as const },
        ].map((column) =>
          column.placed.map(({ band, y, size }, i) => (
            <g key={`${column.x}-${i}`}>
              <rect x={column.x} y={y} width="14" height={size} rx="3" fill="currentColor" className={COLOUR[band.kind]} />
              <text textAnchor={column.anchor} className="fill-foreground text-[14px]">
                <tspan x={column.text} y={y + size / 2 - 3}>
                  {bandName(band)}
                </tspan>
                <tspan x={column.text} y={y + size / 2 + 14} className="font-bold">
                  {amount(band.amount)}
                </tspan>
              </text>
            </g>
          )),
        )}
        {middle.map((node) => (
          <g key={node.title}>
            <rect x="560" y={node.y} width="14" height={node.size} rx="3" fill="currentColor" className={node.colour} />
            <text textAnchor="middle" className="fill-foreground text-[14px]">
              <tspan x="567" y={node.y - 24}>
                {node.title}
              </tspan>
              <tspan x="567" y={node.y - 7} className="font-bold">
                {amount(node.flows.total)}
              </tspan>
            </text>
          </g>
        ))}
      </svg>
    </div>
  );
}
