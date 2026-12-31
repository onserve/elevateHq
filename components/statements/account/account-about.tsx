'use client';

import Link from 'next/link';
import { useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import type { AccountPage, AccountType } from '@/lib/api/service/account-service';
import { useChangeAccountType } from '@/lib/query/use-accounts';
import { TYPE_LABELS } from '../format';

const LINK = 'inline-flex min-h-11 items-center text-[13px] font-medium text-primary';

function Item({ label, value, action }: { label: string; value: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-t py-2.5">
      <div className="min-w-0">
        <p className="text-xs text-muted-foreground">{label}</p>
        <p className="mt-0.5 text-sm font-semibold [overflow-wrap:anywhere]">{value}</p>
      </div>
      {action}
    </div>
  );
}

export function AccountAbout({ page }: { page: AccountPage }) {
  const account = page.account!;
  const [changing, setChanging] = useState(false);
  const sender = page.senders?.[0];
  const senders = (page.senders ?? []).map((s) => s.displayName || s.email).filter(Boolean);
  const keys = (page.vaultKeys ?? []).map((k) => k.label).filter(Boolean);

  return (
    <section aria-label="About this account" className="rounded-xl border bg-card px-6 pt-4 pb-2 shadow-sm">
      <h2 className="mb-1.5 text-lg font-bold">About this account</h2>
      <Item
        label="Type"
        value={account.type ? TYPE_LABELS[account.type] : '—'}
        action={
          <button type="button" className={LINK} aria-label="Change type" onClick={() => setChanging(true)}>
            Change
          </button>
        }
      />
      <Item label="Name on the statement" value={account.nameOnStatement || '—'} />
      <Item
        label="How statements arrive"
        value={sender ? `Gmail, from ${senders.join(', ')}` : 'Uploaded by you'}
        action={
          <Link href="/settings/email" className={LINK}>
            Manage senders
          </Link>
        }
      />
      <Item
        label="Password"
        value={keys.length ? `${keys.join(', ')}, from your vault` : 'None from your vault'}
        action={
          <Link href="/settings" className={LINK}>
            Open the vault
          </Link>
        }
      />
      {changing && <ChangeType page={page} onClose={() => setChanging(false)} />}
    </section>
  );
}

function ChangeType({ page, onClose }: { page: AccountPage; onClose: () => void }) {
  const account = page.account!;
  const [type, setType] = useState<AccountType | undefined>(account.type);
  const [error, setError] = useState<string | null>(null);
  const { mutate, isPending } = useChangeAccountType();
  const imported = page.importedLines ?? 0;
  const changed = !!type && type !== account.type;
  const loan = changed && (type === 'LOAN' || account.type === 'LOAN');
  const waiting = page.linesToReview ?? 0;
  const warn = loan && (imported > 0 || waiting > 0);
  const count = (n: number, what: string) => `${n} ${n === 1 ? 'line' : 'lines'} ${what}`;
  const lines = [
    imported > 0 && (imported === 1 ? '1 imported line' : `${imported} imported lines`),
    waiting > 0 && count(waiting, 'to review'),
  ]
    .filter(Boolean)
    .join(' and ');

  function save() {
    if (!account.id || !type) return;
    setError(null);
    mutate(
      { id: account.id, type, importedLines: loan && imported > 0 ? imported : undefined },
      {
        onSuccess: (result) =>
          result.ok ? onClose() : setError(result.message ?? 'The type could not be changed.'),
        onError: () => setError('The type could not be changed.'),
      },
    );
  }

  return (
    <Dialog open onOpenChange={(open) => !open && !isPending && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Change the account type</DialogTitle>
          <DialogDescription>It is filed on Statements under its type.</DialogDescription>
        </DialogHeader>
        <fieldset className="flex flex-col gap-1">
          <legend className="sr-only">Type</legend>
          {(Object.keys(TYPE_LABELS) as AccountType[]).map((value) => (
            <label key={value} className="flex min-h-11 cursor-pointer items-center gap-2.5 text-sm">
              <input
                type="radio"
                name="account-type"
                className="size-4 accent-[#005d2d]"
                checked={type === value}
                onChange={() => {
                  setType(value);
                  setError(null);
                }}
              />
              {TYPE_LABELS[value]}
            </label>
          ))}
        </fieldset>
        {warn && (
          <p className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-700 dark:bg-amber-950 dark:text-amber-200">
            {type === 'LOAN'
              ? `This account has ${lines}. Every line becomes Loan: labels are reset, categories and Part of are removed, and they leave your totals. Changing back does not restore them.`
              : `This account has ${lines}. Every label is reset: each line becomes Not sure yet, without Part of, and imported ones go back to review. Changing back does not restore them.`}
          </p>
        )}
        {error && (
          <p role="alert" className="text-sm text-red-700 dark:text-red-300">
            {error}
          </p>
        )}
        <DialogFooter>
          <Button variant="outline" disabled={isPending} onClick={onClose}>
            Cancel
          </Button>
          <Button variant={warn ? 'destructive' : 'default'} disabled={!changed || isPending} onClick={save}>
            Change type
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
