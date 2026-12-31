import { formatMoney } from '@/components/shared/money';
import type { GroupFigures } from '@/lib/api/service/group-service';
import type { Frequency } from './group-model';

const PER: Record<Frequency, string> = { DAILY: 'day', WEEKLY: 'week', MONTHLY: 'month', QUARTERLY: 'quarter' };
const amount = (n: number | undefined) => formatMoney(n ?? 0, { currency: false });
const shortDay = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
export const day = (iso: string) => shortDay.format(new Date(`${iso.slice(0, 10)}T00:00:00Z`));
export const monthLong = (month: string) =>
  new Intl.DateTimeFormat('en-GB', { month: 'long', timeZone: 'UTC' }).format(new Date(`${month.slice(0, 7)}-01T00:00:00Z`));

export interface Row {
  label: string;
  value: string;
  /** A loan's figure is what is owed now, whatever the month. */
  owedNow?: boolean;
}

/** The figures as label and value; also the group's steps in the side panel. Nothing is shown for a nil amount. */
export function figureRows(figures: GroupFigures, treasurer: boolean, keptIn?: string): Row[] {
  const month = figures.month ? monthLong(figures.month) : 'the month';
  const rows: (Row | false | undefined)[] = [
    // Nothing expected on any statement: "0 of 0" says nothing, but money that did arrive is shown.
    treasurer &&
      !!(figures.collected?.expected || figures.collected?.amount) && {
        label: `Collected in ${month}`,
        value: figures.collected.expected
          ? `${amount(figures.collected.amount)} of ${amount(figures.collected.expected)}`
          : amount(figures.collected.amount),
      },
    !!figures.putIn && { label: `You put in, ${month}`, value: amount(figures.putIn) },
    !!figures.received && { label: `You received, ${month}`, value: amount(figures.received) },
    !!figures.sentToKeptIn && { label: `Sent to ${keptIn ?? 'where it is kept'}`, value: amount(figures.sentToKeptIn) },
    !!figures.paidOut && { label: `Paid out, ${month}`, value: amount(figures.paidOut) },
    figures.pot?.amount != null && {
      label: figures.pot.on ? `The pot holds, ${day(figures.pot.on)}` : 'The pot holds',
      value: amount(figures.pot.amount),
    },
    !!figures.lastDividends?.on && {
      label: `Dividends, last cycle (${day(figures.lastDividends.on)})`,
      value: amount(figures.lastDividends.amount),
    },
    ...(figures.loans ?? []).map((loan) => ({
      label: `${loan.name}${loan.dueOn ? `, due ${day(loan.dueOn)}` : ''}`,
      value: loan.owed == null ? 'Not known' : amount(loan.owed),
      owedNow: true,
    })),
    ...(figures.myTurns ?? [])
      .filter((turn) => !!turn.receivedOn)
      .map((turn) => ({ label: `Your turn, paid ${day(turn.receivedOn!)}`, value: amount(turn.received) })),
  ];
  return rows.filter((row): row is Row => !!row);
}

const names = (list: { name?: string; amount?: number }[]) =>
  list.map((m) => `${m.name ?? 'People not known as members'} ${amount(m.amount)}`).join(' · ');

/** What the statements show for one group. */
export function GroupSeen({
  figures,
  treasurer,
  keptIn,
  frequencies,
  members,
}: {
  figures: GroupFigures;
  treasurer: boolean;
  keptIn?: string;
  frequencies: Frequency[];
  members: number[];
}) {
  const rows = figureRows(figures, treasurer, keptIn);
  const { collected } = figures;
  const behind = collected?.behind ?? [];
  const unclear = collected?.unclear ?? [];
  const waiting = figures.linesToReview ?? 0;
  const notNamed = collected?.membersNotNamed ?? 0;
  // The last few periods an imported statement covers, or any money arrived in.
  const charts = (treasurer ? (collected?.contributions ?? []) : []).map((contribution) =>
    (contribution.periods ?? []).filter((p) => p.onStatements || p.collected).slice(-6),
  );
  const nothingSeen = !rows.length && !unclear.length && charts.every((periods) => !periods.length);

  return (
    <>
      {charts.map((periods, i) => {
          if (!periods.length) return null;
          const per = PER[frequencies[i] ?? 'MONTHLY'];
          const expected = periods[periods.length - 1].expected ?? 0;
          const max = Math.max(expected, ...periods.map((p) => p.collected ?? 0)) || 1;
          const title = `Collected each ${per}`;
          const label = (start?: string) => (start ? day(start) : '');
          const expectedText = `Expected from ${(members[i] ?? 1) - 1} members: ${amount(expected)} a ${per}`;
          return (
            <div key={i}>
              <h4 className="text-sm font-bold">{title}</h4>
              <div
                role="img"
                aria-label={`${title}: ${periods.map((p) => `${label(p.startsOn)} ${amount(p.collected)}`).join(', ')}. ${expectedText}.`}
                className="mt-2 flex items-end gap-2"
              >
                {periods.map((p) => (
                  <span key={p.number} className="flex min-w-0 flex-1 flex-col items-center gap-1 text-[11px]">
                    <span className="tabular-nums">{amount(p.collected)}</span>
                    <span
                      className="w-full rounded-t bg-violet-600"
                      style={{ height: `${Math.round((80 * (p.collected ?? 0)) / max)}px` }}
                    />
                    <span className="text-muted-foreground">{label(p.startsOn)}</span>
                  </span>
                ))}
              </div>
              <p className="mt-1.5 text-xs text-muted-foreground">{expectedText}</p>
            </div>
          );
        })}
      {treasurer && (behind.length > 0 || unclear.length > 0 || notNamed > 0) && (
        <div className="text-[13px]">
          {behind.length > 0 && (
            <p>
              <strong>Behind{collected?.behindOn ? ` as of ${day(collected.behindOn)}` : ''}: </strong>
              {names(behind)}
            </p>
          )}
          {unclear.length > 0 && (
            <p>
              <strong>Paid, but not counted as a contribution: </strong>
              {names(unclear)}
            </p>
          )}
          {notNamed > 0 && (
            <p>
              {notNamed === 1 ? '1 member is' : `${notNamed} members are`} not known by name, so we can’t tell whether
              they are behind.
            </p>
          )}
        </div>
      )}
      {rows.length > 0 && (
        <dl className="flex flex-col gap-1.5 rounded-lg bg-muted px-3.5 py-2.5 text-[13px]">
          {rows.map((row) => (
            <div key={row.label} className="flex justify-between gap-3">
              <dt>{row.label}</dt>
              <dd className="font-semibold whitespace-nowrap tabular-nums">{row.value}</dd>
            </div>
          ))}
        </dl>
      )}
      {nothingSeen && (
        <p className="rounded-lg bg-muted px-3.5 py-2.5 text-[13px]">Payments found on your statements will show here.</p>
      )}
      {waiting > 0 && (
        <p className="-mt-2 text-xs text-muted-foreground">
          {waiting === 1 ? '1 payment is' : `${waiting} payments are`} still to review, so not in these figures.
        </p>
      )}
    </>
  );
}
