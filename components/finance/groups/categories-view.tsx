'use client';

import { Plus, Trash2 } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { toast } from 'sonner';
import { KINDS } from '@/components/shared/kinds';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import type { Rule } from '@/lib/api/service/category-service';
import {
  useAddCategory,
  useAddIncomeSource,
  useCategories,
  useDeleteRule,
  useIncomeSources,
  useRules,
} from '@/lib/query/use-categories';

const money = (n: number) => n.toLocaleString('en-US');
const monthName = (month: string) =>
  new Date(`${month}-01T00:00:00Z`).toLocaleString('en-US', { month: 'long', timeZone: 'UTC' });
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** Where a rule came from, in words. */
function source(rule: Rule) {
  const date = new Date(rule.learntOn ?? '');
  const day = Number.isNaN(date.getTime()) ? '' : `, ${date.getUTCDate()} ${MONTHS[date.getUTCMonth()]}`;
  const described = rule.originGroup ?? rule.partOf?.name;
  switch (rule.origin) {
    case 'ANSWER':
      return `Your answer${day}`;
    case 'GROUP_DESCRIPTION':
    case 'LOAN_DESCRIPTION':
      return described ? `${described}, as you described it` : 'As you described it';
    default:
      return `You labelled it${day}`;
  }
}

/** Loading, failure with a retry, or the content. */
function Loaded({
  query,
  what,
  children,
}: {
  query: { isPending: boolean; isError: boolean; refetch: () => unknown };
  what: string;
  children: ReactNode;
}) {
  if (query.isPending)
    return (
      <p role="status" className="mt-3 text-sm text-muted-foreground">
        Loading {what}…
      </p>
    );
  if (query.isError)
    return (
      <div role="alert" className="mt-3 flex flex-col items-start gap-2">
        <p className="text-sm">Your {what} could not be loaded.</p>
        <Button variant="outline" size="sm" onClick={() => query.refetch()}>
          Try again
        </Button>
      </div>
    );
  return children;
}

function Panel({ title, note, children }: { title: string; note: string; children: ReactNode }) {
  return (
    <section aria-label={title} className="min-w-0 flex-[1_1_300px] rounded-xl border bg-card p-6 shadow-sm">
      <h2 className="text-[17px] font-bold">{title}</h2>
      <p className="text-[13px] text-muted-foreground">{note}</p>
      {children}
    </section>
  );
}

const LIST = 'mt-3.5 border-t';
const ROW = 'flex min-h-11 items-center justify-between gap-2.5 border-b text-sm';

export function CategoriesView() {
  const categories = useCategories();
  const sources = useIncomeSources();
  const rules = useRules();
  const addCategory = useAddCategory();
  const addSource = useAddIncomeSource();
  const remove = useDeleteRule();
  const [draft, setDraft] = useState('');
  /** The new side gig or business, while its form is open. */
  const [work, setWork] = useState<{ name: string; type: 'GIG' | 'BUSINESS' }>();
  /** A rule whose removal could also change imported lines. */
  const [confirm, setConfirm] = useState<Rule>();

  const spending = (categories.data ?? []).filter((c) => c.kind === 'SPENDING');
  // Pay from work is listed under the work itself, so its two categories are not repeated.
  const otherIncome = (categories.data ?? []).filter(
    (c) => c.kind === 'INCOME' && c.name !== 'Salary' && c.name !== 'Side gig',
  );
  const all = sources.data?.sources ?? [];
  const month = sources.data?.month;
  const own = all.filter((s) => s.type !== 'EMPLOYMENT');

  const submitCategory = () => {
    const name = draft.trim();
    if (!name) return;
    addCategory.mutate(
      { name, kind: 'SPENDING' },
      {
        onSuccess: (r) => {
          if (!r.ok) return;
          if (categories.data?.some((c) => c.id === r.id)) toast.error('You already have this category');
          else setDraft('');
        },
      },
    );
  };
  const submitWork = () => {
    const name = work?.name.trim();
    if (!work || !name) return;
    addSource.mutate({ name, type: work.type }, { onSuccess: (r) => r.ok && setWork(undefined) });
  };
  const removeRule = (rule: Rule, importedLines: number) =>
    remove.mutate(
      { id: rule.id, importedLines },
      {
        onSuccess: async (result) => {
          if (result.ok || result.status !== 409) return;
          // The number is out of date: ask again with what it is now.
          const fresh = await rules.refetch();
          const now = fresh.data?.find((r) => r.id === rule.id);
          // No imported line is left to ask about: just remove it.
          if (now && now.importedLines === 0) removeRule(now, 0);
          else setConfirm(now);
        },
      },
    );

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-start gap-6">
        <Panel title="Spending categories" note="Yours to add to.">
          <Loaded query={categories} what="categories">
            <ul className={LIST}>
              {spending.map((c) => (
                <li key={c.id} className={ROW}>
                  {c.name}
                </li>
              ))}
            </ul>
            <form
              className="mt-3.5 flex items-end gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                submitCategory();
              }}
            >
              <label className="flex min-w-0 flex-1 flex-col gap-1 text-[13px] font-semibold">
                New category
                <Input value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="e.g. School fees" />
              </label>
              <Button type="submit" disabled={addCategory.isPending || !draft.trim()}>
                <Plus aria-hidden="true" />
                Add
              </Button>
            </form>
          </Loaded>
        </Panel>

        <Panel
          title="Income sources"
          note={`Where money you earn comes from${month ? `. ${monthName(month)} totals shown.` : ''}`}
        >
          <Loaded query={sources} what="income sources">
            <ul className={LIST}>
              {all.map((s) => (
                <li key={s.id} className={ROW}>
                  <strong>{s.type === 'GIG' ? `Side gig: ${s.name}` : s.name}</strong>
                  <span>{money(s.income)}</span>
                </li>
              ))}
              {otherIncome.map((c) => (
                <li key={c.id} className={ROW}>
                  <strong>{c.name}</strong>
                </li>
              ))}
            </ul>
          </Loaded>
        </Panel>

        <Panel title="Side gigs and businesses" note="Each one keeps its own income and costs">
          <Loaded query={sources} what="side gigs and businesses">
            <ul className={LIST}>
              {own.map((s) => (
                <li key={s.id} className={`${ROW} py-2`}>
                  <span>
                    <strong className="block">{s.name}</strong>
                    <span className="text-[13px] text-muted-foreground">
                      Income {money(s.income)} · costs {money(s.costs)}
                    </span>
                  </span>
                  <span className="font-semibold">{money(s.net)}</span>
                </li>
              ))}
            </ul>
            {work ? (
              <form
                className="mt-3.5 flex flex-col gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  submitWork();
                }}
              >
                <label className="flex flex-col gap-1 text-[13px] font-semibold">
                  Name
                  <Input autoFocus value={work.name} onChange={(e) => setWork({ ...work, name: e.target.value })} />
                </label>
                <label className="flex flex-col gap-1 text-[13px] font-semibold">
                  Type
                  <select
                    className="h-9 rounded-md border border-input bg-background px-3 text-sm font-normal"
                    value={work.type}
                    onChange={(e) => setWork({ ...work, type: e.target.value as 'GIG' | 'BUSINESS' })}
                  >
                    <option value="GIG">Side gig</option>
                    <option value="BUSINESS">Business</option>
                  </select>
                </label>
                <div className="flex gap-2">
                  <Button type="submit" disabled={addSource.isPending || !work.name.trim()}>
                    Add
                  </Button>
                  <Button type="button" variant="outline" onClick={() => setWork(undefined)}>
                    Cancel
                  </Button>
                </div>
              </form>
            ) : (
              <Button variant="outline" className="mt-3.5" onClick={() => setWork({ name: '', type: 'GIG' })}>
                <Plus aria-hidden="true" />
                Add a side gig or business
              </Button>
            )}
          </Loaded>
        </Panel>
      </div>

      <section aria-label="Rules the app follows" className="rounded-xl border bg-card p-6 shadow-sm">
        <h2 className="text-[17px] font-bold">Rules the app follows</h2>
        <p className="text-[13px] text-muted-foreground">
          Made from your answers, your labels and your groups. Remove one and its payments go back to “Not sure yet”.
        </p>
        <Loaded query={rules} what="rules">
          {rules.data?.length ? (
            <div className="mt-3.5 overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b text-[13px] text-muted-foreground">
                  <tr>
                    <th scope="col" className="py-2 pr-3">When a payment is</th>
                    <th scope="col" className="py-2 pr-3">It becomes</th>
                    <th scope="col" className="py-2 pr-3">Where the rule came from</th>
                    <th scope="col">
                      <span className="sr-only">Remove</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {rules.data.map((rule) => {
                    const kind = KINDS[rule.kind];
                    const part = rule.partOf?.name ?? rule.category?.name;
                    return (
                      <tr key={rule.id} className="border-b">
                        <th scope="row" className="py-2 pr-3 font-medium">{rule.description}</th>
                        <td className="py-2 pr-3">
                          <span aria-hidden="true" className={`mr-2 inline-block size-2.5 rounded-sm ${kind.swatch}`} />
                          <strong>{kind.label}</strong>
                          {part && ` · ${part}`}
                        </td>
                        <td className="py-2 pr-3">{source(rule)}</td>
                        <td className="text-right">
                          <Button
                            variant="ghost"
                            size="icon"
                            aria-label={`Remove the rule for ${rule.description}`}
                            disabled={remove.isPending}
                            onClick={() => (rule.importedLines > 0 ? setConfirm(rule) : removeRule(rule, 0))}
                          >
                            <Trash2 aria-hidden="true" />
                          </Button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="mt-3.5 text-sm">No rules left. New answers and labels will add them back.</p>
          )}
        </Loaded>
      </section>

      <AlertDialog open={!!confirm} onOpenChange={(open) => !open && setConfirm(undefined)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove this rule?</AlertDialogTitle>
            <AlertDialogDescription>
              It is also about {confirm?.importedLines} imported {confirm?.importedLines === 1 ? 'line' : 'lines'}.
              Change them too, or leave them as they are.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep the rule</AlertDialogCancel>
            <AlertDialogAction variant="outline" onClick={() => confirm && removeRule(confirm, 0)}>
              Remove, leave them
            </AlertDialogAction>
            <AlertDialogAction onClick={() => confirm && removeRule(confirm, confirm.importedLines)}>
              Remove and change them
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
