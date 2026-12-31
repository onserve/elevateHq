'use client';

import { ArrowLeftRight, Check, CircleAlert, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { KindPill } from '@/components/shared/kind-pill';
import { KINDS } from '@/components/shared/kinds';
import { ListPagination } from '@/components/shared/list-pagination';
import { formatMoney } from '@/components/shared/money';
import { Button } from '@/components/ui/button';
import type {
  LineDirection,
  LineKind,
  LineState,
  StatementLine,
  StatementReview,
} from '@/lib/api/service/statement-service';
import { getStatementLines } from '@/lib/api/service/statement-service';
import { useMoveLines, useStatementLines } from '@/lib/query/use-statement';
import { cn } from '@/lib/utils';
import { LinePanel } from './line-panel';

const PAGE_SIZE = 50;

export interface LinesFocus {
  state: LineState;
  lineId?: string;
  /** Changes on every "Check it", so the list starts over on the line. */
  nonce: number;
}

/** Ticked rows, or everything that matches the filter (ADR 0002). */
type Selected = { ids: string[] } | { all: true; direction?: LineDirection };

const NONE: Selected = { ids: [] };

const day = new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: 'short', timeZone: 'UTC' });

export function StatementLines({
  statementId,
  review,
  focus,
}: {
  statementId: string;
  review: StatementReview;
  focus: LinesFocus;
}) {
  const [state, setState] = useState<LineState>(focus.state);
  const [kind, setKind] = useState<LineKind>();
  const [page, setPage] = useState(0);
  const [selected, setSelected] = useState<Selected>(NONE);

  const [expanding, setExpanding] = useState(false);
  // Moves on when the list changes, so a slow answer doesn't select rows of the old one.
  const listed = useRef(0);

  // The line in the side panel.
  const [focusId, setFocusId] = useState(focus.lineId);

  // "Check it": turn to the page the line is on.
  useEffect(() => {
    if (!focus.lineId) return;
    let stopped = false;
    const list = listed.current;
    void (async () => {
      for (let next = 0; ; next++) {
        const found = await getStatementLines(statementId, { state: focus.state, page: next, size: PAGE_SIZE });
        if (stopped || list !== listed.current) return;
        if (found.content?.some((l) => l.id === focus.lineId)) return setPage(next);
        if (found.last || !found.content?.length) return;
      }
    })().catch(() => {}); // The list shows its own error, and the panel still has the line.
    return () => {
      stopped = true;
    };
  }, [statementId, focus]);

  const lines = useStatementLines(statementId, { state, kind, page, size: PAGE_SIZE });
  const move = useMoveLines(statementId);

  const tab = state === 'TO_REVIEW' ? review.toReview : review.imported;
  const inKind = kind ? (tab?.byKind?.find((k) => k.kind === kind)?.lines ?? 0) : (tab?.lines ?? 0);
  const direction = 'all' in selected ? selected.direction : undefined;
  // The overview does not count by direction, so ask for that count.
  const byDirection = useStatementLines(statementId, { state, kind, direction, page: 0, size: 1 }, !!direction);
  const counting = !!direction && (byDirection.isPlaceholderData || !byDirection.data);
  const count = 'ids' in selected ? selected.ids.length : direction ? (byDirection.data?.totalElements ?? 0) : inKind;

  const content = lines.data?.content ?? [];
  const pageCount = lines.data?.totalPages ?? 0;
  // The last lines of the last page moved away: go back to the page that is now last.
  if (!lines.isPlaceholderData && page > 0 && pageCount > 0 && page >= pageCount) setPage(pageCount - 1);

  // Nothing picked yet: open the line that needs the user most, and stay on it.
  if (!focusId && !lines.isPlaceholderData && content.length > 0) {
    const first =
      content.find((l) => (l.kind ?? 'NOT_SURE') === 'NOT_SURE') ?? content.find((l) => l.check?.needed && !l.check.confirmedAt);
    setFocusId((first ?? content[0]).id);
  }

  const isChecked = (line: StatementLine) =>
    'ids' in selected ? selected.ids.includes(line.id!) : !selected.direction || line.direction === selected.direction;
  const flip = (ids: string[], id: string) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]);
  const toggle = async (line: StatementLine) => {
    if ('ids' in selected) return setSelected({ ids: flip(selected.ids, line.id!) });
    // Everything that matches is selected, also on other pages: fetch their ids to leave one out.
    const list = listed.current;
    setExpanding(true);
    try {
      const ids: string[] = [];
      for (let next = 0, last = false; !last; next++) {
        const found = await getStatementLines(statementId, {
          state,
          kind,
          direction: selected.direction,
          page: next,
          size: 200,
        });
        ids.push(...(found.content ?? []).map((l) => l.id!));
        last = found.last || !found.content?.length;
      }
      if (list === listed.current) setSelected({ ids: flip(ids, line.id!) });
    } catch {
      toast.error('The selection could not be changed. Please try again.');
    } finally {
      setExpanding(false);
    }
  };
  const allChecked = 'all' in selected && !selected.direction;

  const show = (next: LineState, nextKind?: LineKind) => {
    listed.current++;
    setState(next);
    setKind(nextKind);
    setPage(0);
    setSelected(NONE);
    setFocusId(undefined);
  };

  const submit = () => {
    const selection =
      'ids' in selected
        ? { lineIds: selected.ids }
        : { filter: { state, kind, direction: selected.direction, expectedCount: count } };
    move.mutate(
      { to: state === 'TO_REVIEW' ? 'import' : 'undo-import', selection },
      { onSettled: () => setSelected(NONE) },
    );
  };

  const tabs: [LineState, string, number][] = [
    ['TO_REVIEW', 'To review', review.toReview?.lines ?? 0],
    ['IMPORTED', 'Imported', review.imported?.lines ?? 0],
  ];
  const kinds = (Object.keys(KINDS) as LineKind[]).filter(
    (k) => k === kind || (tab?.byKind?.find((c) => c.kind === k)?.lines ?? 0) > 0,
  );
  const segment = (on: boolean) =>
    cn(
      'inline-flex min-h-9 items-center gap-1.5 rounded-md px-3 text-xs font-semibold',
      on ? 'bg-background shadow-sm' : 'text-muted-foreground',
    );

  return (
    <>
    <section aria-label="Transactions" className="min-w-0 flex-[2_1_620px] overflow-hidden rounded-xl border bg-card shadow-sm">
      <div className="flex flex-col gap-3 border-b p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div role="group" aria-label="Show" className="flex rounded-lg bg-muted p-1">
            {tabs.map(([value, label, n]) => (
              <button key={value} type="button" aria-pressed={state === value} className={segment(state === value)} onClick={() => show(value)}>
                {label} ({n.toLocaleString('en-US')})
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[13px] text-muted-foreground">Select:</span>
            <Button variant="outline" size="sm" className="rounded-full border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950 dark:text-emerald-300" onClick={() => setSelected({ all: true, direction: 'CREDIT' })}>
              Credits
            </Button>
            <Button variant="outline" size="sm" className="rounded-full border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-800 dark:bg-rose-950 dark:text-rose-300" onClick={() => setSelected({ all: true, direction: 'DEBIT' })}>
              Debits
            </Button>
          </div>
        </div>
        <div role="group" aria-label="Filter by what it is" className="flex flex-wrap gap-1.5">
          <button type="button" aria-pressed={!kind} className={cn(segment(!kind), 'border', !kind && 'bg-muted')} onClick={() => show(state)}>
            All <span className="text-muted-foreground">{tab?.lines ?? 0}</span>
          </button>
          {kinds.map((k) => (
            <button key={k} type="button" aria-pressed={kind === k} className={cn(segment(kind === k), 'border', kind === k && 'bg-muted')} onClick={() => show(state, k)}>
              <span aria-hidden="true" className={cn('size-2 rounded-[2px]', KINDS[k].swatch)} />
              {KINDS[k].label}{' '}
              <span className="text-muted-foreground">{tab?.byKind?.find((c) => c.kind === k)?.lines ?? 0}</span>
            </button>
          ))}
        </div>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[600px] text-left">
          <thead className="border-b text-xs text-muted-foreground">
            <tr>
              <th scope="col" className="w-[6%] px-4 py-2">
                <input type="checkbox" aria-label="Select all" className="size-4 accent-foreground" checked={allChecked} disabled={inKind === 0} onChange={() => setSelected(allChecked ? NONE : { all: true })} />
              </th>
              <th scope="col" className="w-[11%] px-2 py-2">Date</th>
              <th scope="col" className="w-[45%] px-2 py-2">Transaction</th>
              <th scope="col" className="w-[22%] px-2 py-2">What it is</th>
              <th scope="col" className="w-[16%] px-4 py-2 text-right">{review.statement?.currency || 'KES'}</th>
            </tr>
          </thead>
          <tbody>
            {content.map((line) => (
              <Row key={line.id} line={line} checked={isChecked(line)} onToggle={() => void toggle(line)} disabled={expanding} focused={line.id === focusId} onFocus={() => setFocusId(line.id)} />
            ))}
          </tbody>
        </table>
      </div>
      {lines.isPending && <p role="status" className="p-8 text-center text-sm text-muted-foreground">Loading transactions</p>}
      {lines.isError && (
        <div className="flex flex-col items-center gap-2 p-8">
          <p role="alert" className="text-sm">The transactions could not be loaded.</p>
          <Button variant="outline" size="sm" onClick={() => lines.refetch()}>Try again</Button>
        </div>
      )}
      {lines.data && content.length === 0 && (
        <p className="p-8 text-center text-sm text-muted-foreground">
          {state === 'TO_REVIEW' ? 'Nothing to review here.' : 'Nothing imported yet.'}
        </p>
      )}
      {count > 0 && (
        <div className={cn('flex flex-wrap items-center justify-between gap-3 border-t px-4 py-3', state === 'TO_REVIEW' ? 'bg-muted' : 'bg-red-50 dark:bg-red-950')}>
          <span className="text-sm font-semibold">
            {count === 1 ? '1 transaction selected' : `${count.toLocaleString('en-US')} transactions selected`}
          </span>
          {state === 'TO_REVIEW' ? (
            <Button disabled={move.isPending || counting || expanding} onClick={submit}>
              Import Selected <Check aria-hidden="true" className="size-4" />
            </Button>
          ) : (
            <Button variant="destructive" disabled={move.isPending || counting || expanding} onClick={submit}>
              Unselect &amp; Delete <Trash2 aria-hidden="true" className="size-4" />
            </Button>
          )}
        </div>
      )}
      {lines.data && pageCount > 1 && (
        <div className="px-4 pb-3">
          <ListPagination
            data={{
              totalPages: pageCount,
              totalElements: lines.data.totalElements,
              number: lines.data.number,
              size: lines.data.size,
              first: lines.data.first,
              last: lines.data.last,
            }}
            onPageChange={setPage}
          />
        </div>
      )}
    </section>
    <LinePanel statementId={statementId} review={review} lineId={focusId} listed={content.find((l) => l.id === focusId)} />
    </>
  );
}

function Row({
  line,
  checked,
  onToggle,
  disabled,
  focused,
  onFocus,
}: {
  disabled: boolean;
  onFocus: () => void;
  line: StatementLine;
  checked: boolean;
  onToggle: () => void;
  focused: boolean;
}) {
  const low = !!line.check?.needed && !line.check.confirmedAt;
  const matched = line.labelledBy === 'MATCH';
  const sub = low ? 'Read with low confidence' : line.reason;
  const what = line.partOf?.name ?? line.category?.name;
  const credit = line.direction === 'CREDIT';
  const description = line.description ?? line.counterparty ?? 'Transaction';

  return (
    <tr aria-current={focused || undefined} className={cn('border-b last:border-0', focused && 'bg-[#e6efea] dark:bg-[#005d2d]/30')}>
      <td className="px-4 py-2.5">
        <input type="checkbox" aria-label={`Select ${description}`} className="size-4 accent-foreground" checked={checked} disabled={disabled} onChange={onToggle} />
      </td>
      <td className="px-2 py-2.5 text-[13px] font-medium whitespace-nowrap">{line.date ? day.format(new Date(line.date)) : '—'}</td>
      <td className="px-2 py-2.5">
        <button type="button" aria-pressed={focused} className="block text-left text-sm font-semibold hover:underline" onClick={onFocus}>
          {description}
        </button>
        {sub && (
          <span className={cn('flex items-center gap-1 text-xs', low ? 'text-amber-800 dark:text-amber-300' : 'text-muted-foreground')}>
            {low && <CircleAlert aria-hidden="true" className="size-3 shrink-0" />}
            {!low && matched && <ArrowLeftRight aria-hidden="true" className="size-3 shrink-0" />}
            {sub}
          </span>
        )}
      </td>
      <td className="px-2 py-2.5">
        <KindPill kind={line.kind ?? 'NOT_SURE'} />
        {what && <span className="mt-0.5 block text-xs text-muted-foreground">{what}</span>}
      </td>
      <td className={cn('px-4 py-2.5 text-right text-sm font-bold whitespace-nowrap tabular-nums', credit && 'text-emerald-700 dark:text-emerald-400')}>
        {line.amount == null ? '—' : `${credit ? '+' : '−'}${formatMoney(Math.abs(line.amount), { currency: false, decimals: 2 })}`}
      </td>
    </tr>
  );
}
