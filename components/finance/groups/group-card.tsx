import type { GroupFigures } from '@/lib/api/service/group-service';
import { GroupSeen } from './group-figures';
import { MONTHS, toNumber, turnDate, type ContributionForm, type GroupForm, type PaidTo } from './group-model';

const PAID: Record<PaidTo, string> = {
  MY_MPESA: 'your M-Pesa',
  GROUP_PAYBILL: 'the group’s paybill',
  GROUP_BANK: 'the group’s bank account',
  ANOTHER_MEMBER: 'another member’s M-Pesa',
};
const PER = { DAILY: 'day', WEEKLY: 'week', MONTHLY: 'month', QUARTERLY: 'quarter' };
const kfmt = (n: number) => Math.round(n).toLocaleString('en-US');

const byDay = (c: ContributionForm) => c.frequency === 'DAILY' || c.frequency === 'WEEKLY';
const monthName = (d: Date) => MONTHS[d.getUTCMonth()];
const longLabel = (c: ContributionForm, d: Date) =>
  `${byDay(c) ? `${d.getUTCDate()} ` : ''}${monthName(d)} ${d.getUTCFullYear()}`;
const shortLabel = (c: ContributionForm, d: Date, year: boolean) => {
  const month = monthName(d).slice(0, 3);
  if (byDay(c)) return `${d.getUTCDate()} ${month}`;
  return year ? `${month} ’${String(d.getUTCFullYear()).slice(2)}` : month;
};

/** Up to this many turns are drawn one by one; more are a track. */
const STRIP_MAX = 13;

function Contribution({ c, form, keptIn, today }: { c: ContributionForm; form: GroupForm; keptIn?: string; today: Date }) {
  const amount = toNumber(c.amount);
  const members = toNumber(c.members);
  if (!(amount > 0) || !(members >= 2) || !c.startDate) {
    return (
      <p className="text-[13px] text-muted-foreground">
        Add the amount, members and start date to see this contribution.
      </p>
    );
  }
  const n = Math.min(500, Math.round(members));
  const per = PER[c.frequency];
  const head = `${kfmt(amount)} each ${per} · ${n} members`;
  const title = <h4 className="text-sm font-bold">{head}</h4>;

  if (c.style === 'POT') {
    const shareOut = c.shareOutDate ? new Date(`${c.shareOutDate}T00:00:00Z`) : null;
    return (
      <div>
        <div className="flex flex-wrap items-baseline justify-between gap-x-3">
          {title}
          <span className="text-[13px]">Kept in a pot</span>
        </div>
        <p className="mt-1.5 text-[13px]">
          {form.role === 'TREASURER'
            ? `Expected from the other ${n - 1} members: ${kfmt(amount * (n - 1))} a ${per}. `
            : `You put in ${kfmt(amount)} a ${per}. `}
          {keptIn ? `Kept in ${keptIn}. ` : 'Kept by the group. '}
          {shareOut ? `Shared out in ${monthName(shareOut)} ${shareOut.getUTCFullYear()}.` : 'No share-out date set.'}
        </p>
      </div>
    );
  }

  const turn = Math.max(1, Math.min(n, Math.round(toNumber(c.myTurn) || 1)));
  const date = (i: number) => turnDate(c.startDate, c.frequency, i);
  let now = -1;
  for (let i = n - 1; i >= 0 && now < 0; i--) if (date(i) <= today) now = i;
  const when = longLabel(c, date(turn - 1));
  const description = `${head}. One member takes the pot each ${per}. You are number ${turn}, in ${when}.`;
  const at = (i: number) => (100 * i) / (n - 1);
  const shown = (i: number) => n <= 9 || i === 0 || i === n - 1 || i === turn - 1 || i === now;
  // A month's year is written on the first label, and again where the labels reach a new one.
  const newYear = (i: number) => {
    let before = i - 1;
    while (before >= 0 && !shown(before)) before--;
    return before < 0 || date(before).getUTCFullYear() !== date(i).getUTCFullYear();
  };

  return (
    <div>
      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        {title}
        <span className="text-[13px]">
          Your turn: <strong>{when}</strong> · you receive {kfmt(amount * (n - 1))}
        </span>
      </div>
      {n <= STRIP_MAX ? (
        <div role="img" aria-label={description} className="mt-2 flex gap-1">
          {Array.from({ length: n }, (_, i) => {
            const you = i === turn - 1;
            return (
              <span key={i} className="flex min-w-0 flex-1 flex-col items-center gap-0.5">
                <span
                  className={`flex h-[30px] w-full items-center justify-center rounded-md border text-[11px] ${
                    you
                      ? 'border-blue-600 bg-blue-600 font-bold text-white'
                      : i === now
                        ? 'border-2 border-foreground bg-background font-bold'
                        : 'bg-muted'
                  }`}
                >
                  {you ? 'You' : i + 1}
                </span>
                <span className="min-h-3.5 text-[10px] whitespace-nowrap text-muted-foreground">
                  {shown(i) ? shortLabel(c, date(i), newYear(i)) : ''}
                </span>
              </span>
            );
          })}
        </div>
      ) : (
        <div role="img" aria-label={description} className="mt-2">
          <div className="relative h-[30px] rounded-md border bg-muted">
            {now >= 0 && (
              <span className="absolute -inset-y-px w-1 rounded-sm bg-foreground" style={{ left: `calc(${at(now)}% - 2px)` }} />
            )}
            <span
              className="absolute top-[3px] flex h-[22px] w-9 items-center justify-center rounded bg-blue-600 text-[11px] font-bold text-white"
              style={{ left: `clamp(0px, calc(${at(turn - 1)}% - 18px), calc(100% - 36px))` }}
            >
              You
            </span>
          </div>
          <div className="mt-0.5 flex justify-between gap-2 text-[10px] text-muted-foreground">
            <span>Turn 1: {longLabel(c, date(0))}</span>
            <span>
              Turn {n}: {longLabel(c, date(n - 1))}
            </span>
          </div>
        </div>
      )}
    </div>
  );
}

function labelRules(form: GroupForm, keptIn?: string) {
  const saved = 'bg-blue-600';
  const rules: { from: string; to: string; colour: string }[] = [];
  if (form.role === 'TREASURER') {
    rules.push({ from: 'Members’ payments to you', to: 'Group money', colour: 'bg-violet-600' });
    if (keptIn) rules.push({ from: `Moving them to ${keptIn}`, to: 'Group money', colour: 'bg-violet-600' });
    rules.push({ from: 'Your own contribution', to: 'Saved', colour: saved });
  } else rules.push({ from: 'What you pay in', to: 'Saved', colour: saved });
  if (form.contributions.some((c) => c.style === 'ROTATING'))
    rules.push({ from: 'Your payout', to: 'Saved, coming back (not income)', colour: saved });
  if (form.lends) {
    rules.push({ from: 'Borrowing from the group', to: 'Loan', colour: 'bg-orange-600' });
    rules.push({ from: 'Interest you pay the group', to: 'Spending: cost of borrowing', colour: 'bg-rose-600' });
  }
  if (form.hasDividends) rules.push({ from: 'Dividends', to: 'Income', colour: 'bg-emerald-600' });
  return rules;
}

/** What Finance will show for the group as the form describes it. */
export function GroupCard({
  form,
  keptIn,
  today = new Date(),
  figures,
}: {
  form: GroupForm;
  keptIn?: string;
  today?: Date;
  /** What the statements show. Left out in the form's preview. */
  figures?: GroupFigures;
}) {
  const treasurer = form.role === 'TREASURER';
  const rate = toNumber(form.lendingRate);
  const extras = [
    form.lends ? `Members can borrow at ${Number.isFinite(rate) ? rate : 0}%` : '',
    form.hasDividends ? `Dividends every ${MONTHS[Number(form.dividendMonth) - 1]}` : '',
  ].filter(Boolean);
  const strip = form.contributions.some((c) => c.style === 'ROTATING' && toNumber(c.members) <= STRIP_MAX);

  return (
    <article aria-label="Group card" className="flex flex-col gap-4 rounded-xl border bg-card p-6 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div className="min-w-0 flex-[1_1_220px]">
          <h3 className="text-[17px] font-bold">{form.name.trim() || 'Unnamed group'}</h3>
          <p className="text-[13px] text-muted-foreground">
            Paid to {PAID[form.paidTo]}
            {keptIn && !treasurer ? ` · kept in ${keptIn}` : ''}
          </p>
        </div>
        <span
          className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
            treasurer
              ? 'bg-violet-50 text-violet-700 dark:bg-violet-950 dark:text-violet-300'
              : 'bg-blue-50 text-blue-700 dark:bg-blue-950 dark:text-blue-300'
          }`}
        >
          {treasurer ? 'You’re the treasurer' : 'You’re a member'}
        </span>
      </div>
      {form.contributions.map((c) => (
        <Contribution key={c.key} c={c} form={form} keptIn={keptIn} today={today} />
      ))}
      {strip && (
        <p className="-mt-1.5 flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            <span aria-hidden="true" className="size-3 rounded-[3px] border-2 border-foreground" />
            Now
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span aria-hidden="true" className="size-3 rounded-[3px] bg-blue-600" />
            Your turn
          </span>
        </p>
      )}
      {figures ? (
        <GroupSeen
          figures={figures}
          treasurer={treasurer}
          keptIn={keptIn}
          frequencies={form.contributions.map((c) => c.frequency)}
          members={form.contributions.map((c) => toNumber(c.members))}
        />
      ) : (
        <p className="rounded-lg bg-muted px-3.5 py-2.5 text-[13px]">
          Payments found on your statements will show here.
        </p>
      )}
      {extras.length > 0 && <p className="text-[13px]">{extras.join(' · ')}</p>}
      <div className="border-t pt-3.5">
        <p className="mb-2 text-xs font-bold tracking-wide text-muted-foreground uppercase">
          How its payments get labelled
        </p>
        <ul aria-label="How its payments get labelled" className="flex flex-col gap-2">
          {labelRules(form, keptIn).map((rule) => (
            <li key={rule.from} className="grid grid-cols-[minmax(0,1fr)_16px_minmax(0,1fr)] items-center gap-2 text-[13px]">
              <span>{rule.from}</span>
              <span aria-hidden="true" className="text-muted-foreground">
                →
              </span>
              <span className="inline-flex items-center gap-1.5 font-semibold">
                <span aria-hidden="true" className={`size-2.5 flex-none rounded-[3px] ${rule.colour}`} />
                {rule.to}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </article>
  );
}
