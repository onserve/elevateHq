'use client';

import { ArrowLeft, Plus } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import type { Group } from '@/lib/api/service/group-service';
import { useAccounts } from '@/lib/query/use-accounts';
import { useApplyGroup, useDeleteGroup, useGroups, useSaveGroup } from '@/lib/query/use-groups';
import { GroupCard } from './group-card';
import { GroupFormFields } from './group-form';
import { CategoriesView } from './categories-view';
import { blankGroup, toForm, toRequest, type GroupForm } from './group-model';

const lines = (n: number) => `${n} imported ${n === 1 ? 'line' : 'lines'}`;

function withNumber(name: string, last4?: string) {
  return last4 && !name.includes(last4) ? `${name} ••${last4}` : name;
}

export function GroupsView() {
  const groups = useGroups();
  const accounts = useAccounts();
  const save = useSaveGroup();
  const apply = useApplyGroup();
  const remove = useDeleteGroup();
  // Unsaved changes, per group. A new group exists only here until it is saved.
  const [drafts, setDrafts] = useState<Record<string, GroupForm>>({});
  const [added, setAdded] = useState<string[]>([]);
  const [selected, setSelected] = useState<string>();
  const [errors, setErrors] = useState<string[]>([]);
  /** Imported lines a saved group's rules would change, waiting for the user's word. */
  const [confirm, setConfirm] = useState<{ id: string; importedLines: number }>();
  const [first] = useState(blankGroup);
  const [tab, setTab] = useState<'groups' | 'categories'>('groups');

  const saved: Group[] = groups.data ?? [];
  const ids = [...saved.map((g) => g.id), ...added];
  // With no group yet, the form for the first one is already open. What was typed there stays.
  if (groups.data && (drafts['new-0'] || ids.length === 0)) ids.unshift('new-0');
  const id = selected && ids.includes(selected) ? selected : ids[0];
  const group = saved.find((g) => g.id === id);
  const formOf = (key: string) => {
    const stored = saved.find((g) => g.id === key);
    return drafts[key] ?? (stored ? toForm(stored) : first);
  };

  const pick = (key: string) => {
    setSelected(key);
    setErrors([]);
  };
  const discard = (key: string) => {
    setDrafts((all) => Object.fromEntries(Object.entries(all).filter(([k]) => k !== key)));
    setAdded((all) => all.filter((k) => k !== key));
    setErrors([]);
  };
  const addGroup = () => {
    // Skips 'new-0', the form shown when there is no group.
    let n = 1;
    while (added.includes(`new-${n}`)) n++;
    const key = `new-${n}`;
    setDrafts((all) => ({ ...all, [key]: blankGroup() }));
    setAdded((all) => [...all, key]);
    pick(key);
  };

  const options = (accounts.data?.groups ?? [])
    .filter((g) => g.type !== 'LOAN')
    .flatMap((g) => g.accounts ?? [])
    .flatMap((a) => (a.id ? [{ id: a.id, name: withNumber(a.displayName ?? a.nameOnStatement ?? 'Account', a.numberLast4) }] : []));
  if (group?.keptIn && !options.some((o) => o.id === group.keptIn?.accountId)) {
    options.push({ id: group.keptIn.accountId, name: withNumber(group.keptIn.name, group.keptIn.numberLast4) });
  }

  const form = id ? formOf(id) : undefined;
  const busy = save.isPending || remove.isPending;

  const submit = () => {
    if (!id || !form) return;
    const request = toRequest(form);
    if ('errors' in request) {
      setErrors(request.errors);
      return;
    }
    setErrors([]);
    save.mutate(
      { id: group?.id, body: request.body },
      {
        onSuccess: (result) => {
          if (!result.ok) {
            if (result.message) setErrors([result.message]);
            return;
          }
          discard(id);
          setSelected(result.data.group.id);
          if (result.data.importedLines > 0) {
            setConfirm({ id: result.data.group.id, importedLines: result.data.importedLines });
          }
        },
      },
    );
  };

  const applyLines = (change: { id: string; importedLines: number }) =>
    apply.mutate(change, {
      onSuccess: async (result) => {
        if (result.ok || result.status !== 409) return;
        // The number is out of date: ask again with what it is now.
        const fresh = await groups.refetch();
        const count = fresh.data?.find((g) => g.id === change.id)?.importedLinesToChange;
        if (count) setConfirm({ id: change.id, importedLines: count });
      },
    });
  const waiting = group?.importedLinesToChange ?? 0;

  return (
    <div className="mx-auto flex max-w-[1180px] flex-col gap-6 p-8">
      <div>
        <Link href="/finance" className="inline-flex min-h-8 items-center gap-1.5 text-sm font-medium text-primary">
          <ArrowLeft aria-hidden="true" className="size-4" />
          Finance
        </Link>
        <h1 className="mt-1 text-3xl font-bold tracking-tight">Groups and categories</h1>
        <p className="mt-1 max-w-[720px] text-[15px] text-muted-foreground">
          Tell the app once how each group works. It then labels every payment to and from the group, on every
          statement.
        </p>
      </div>

      <div role="tablist" aria-label="Groups and categories" className="flex gap-1 border-b">
        {(
          [
            ['groups', 'Groups'],
            ['categories', 'Categories and rules'],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={tab === key}
            onClick={() => setTab(key)}
            className={`-mb-px min-h-10 border-b-2 px-3 text-sm font-semibold ${
              tab === key ? 'border-primary text-foreground' : 'border-transparent text-muted-foreground'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'categories' ? (
        <CategoriesView />
      ) : groups.isPending ? (
        <p role="status" className="text-sm text-muted-foreground">
          Loading your groups…
        </p>
      ) : groups.isError ? (
        <div role="alert" className="flex flex-col items-start gap-3">
          <p className="text-sm">Your groups could not be loaded.</p>
          <Button variant="outline" onClick={() => groups.refetch()}>
            Try again
          </Button>
        </div>
      ) : (
        id &&
        form && (
          <>
            <div className="flex flex-wrap items-center gap-2">
              {ids.map((key) => (
                <button
                  key={key}
                  type="button"
                  aria-pressed={key === id}
                  onClick={() => pick(key)}
                  className={`min-h-10 rounded-full border px-3.5 text-[13px] font-semibold ${
                    key === id ? 'border-foreground bg-foreground text-background' : 'bg-background'
                  }`}
                >
                  {formOf(key).name.trim() || 'New group'}
                </button>
              ))}
              <Button variant="outline" className="rounded-full border-dashed" onClick={addGroup}>
                <Plus aria-hidden="true" />
                Add a group
              </Button>
            </div>

            <div className="flex flex-wrap items-start gap-6">
              <section
                aria-label="Describe the group"
                className="min-w-0 flex-[1_1_520px] rounded-xl border bg-card p-6 shadow-sm"
              >
                <form
                  noValidate
                  className="flex flex-col gap-4"
                  onSubmit={(e) => {
                    e.preventDefault();
                    submit();
                  }}
                >
                  <div>
                    <h2 className="text-[17px] font-bold">How the group works</h2>
                    <p className="text-[13px] text-muted-foreground">
                      {drafts[id] || !group
                        ? 'Your changes apply to every statement, old and new.'
                        : 'This is how the group is described today.'}
                    </p>
                  </div>
                  <fieldset disabled={busy} className="flex min-w-0 flex-col gap-4">
                    <GroupFormFields
                      form={form}
                      accounts={options}
                      onChange={(next) => setDrafts((all) => ({ ...all, [id]: next }))}
                    />
                  </fieldset>
                  {group && waiting > 0 && (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-muted px-3.5 py-2.5">
                      <p className="text-[13px]">Its rules would also change {lines(waiting)}.</p>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={busy || apply.isPending}
                        onClick={() => setConfirm({ id: group.id, importedLines: waiting })}
                      >
                        Change them…
                      </Button>
                    </div>
                  )}
                  {errors.length > 0 && (
                    <ul role="alert" className="text-sm text-destructive">
                      {errors.map((error) => (
                        <li key={error}>{error}</li>
                      ))}
                    </ul>
                  )}
                  <div className="flex flex-wrap gap-2 border-t pt-4">
                    <Button type="submit" disabled={busy || (!!group && !drafts[id])}>
                      {save.isPending ? 'Saving…' : 'Save group'}
                    </Button>
                    {(drafts[id] || added.includes(id)) && (
                      <Button type="button" variant="outline" disabled={busy} onClick={() => discard(id)}>
                        {group ? 'Undo my changes' : 'Discard'}
                      </Button>
                    )}
                    {group && (
                      <AlertDialog>
                        <AlertDialogTrigger asChild>
                          <Button type="button" variant="ghost" className="ml-auto text-destructive" disabled={busy}>
                            Delete group
                          </Button>
                        </AlertDialogTrigger>
                        <AlertDialogContent>
                          <AlertDialogHeader>
                            <AlertDialogTitle>Delete {group.name}?</AlertDialogTitle>
                            <AlertDialogDescription>
                              Its rules are removed and no payment is part of it any more.
                              {group.importedLines > 0 &&
                                ` This also changes ${lines(group.importedLines)}: they go back to Not sure yet, or to what another rule says.`}
                            </AlertDialogDescription>
                          </AlertDialogHeader>
                          <AlertDialogFooter>
                            <AlertDialogCancel>Keep it</AlertDialogCancel>
                            <AlertDialogAction
                              variant="destructive"
                              onClick={() =>
                                remove.mutate(
                                  { id: group.id, importedLines: group.importedLines },
                                  { onSuccess: (result) => result.ok && discard(group.id) },
                                )
                              }
                            >
                              Delete
                            </AlertDialogAction>
                          </AlertDialogFooter>
                        </AlertDialogContent>
                      </AlertDialog>
                    )}
                  </div>
                </form>
              </section>

              <div className="flex min-w-0 flex-[1_1_440px] flex-col gap-3">
                <div>
                  <h2 className="text-[17px] font-bold">What Finance will show</h2>
                  <p className="text-[13px] text-muted-foreground">
                    The same card for every group. It changes as you edit.
                  </p>
                </div>
                <GroupCard form={form} keptIn={options.find((o) => o.id === form.keptInAccountId)?.name} />
              </div>
            </div>
          </>
        )
      )}

      <AlertDialog open={!!confirm} onOpenChange={(open) => !open && setConfirm(undefined)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Change imported lines too?</AlertDialogTitle>
            <AlertDialogDescription>
              The group is saved. Its rules would also change {lines(confirm?.importedLines ?? 0)} on your Finance
              page.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Leave them</AlertDialogCancel>
            <AlertDialogAction onClick={() => confirm && applyLines(confirm)}>Change them</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
