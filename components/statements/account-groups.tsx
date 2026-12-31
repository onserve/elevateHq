import { Building2, Landmark, Mail, Pencil, PiggyBank, Smartphone, Upload } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { StatusPill } from '@/components/shared/status-pill';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import type { Account, Statement } from '@/lib/api/service/account-service';
import type { Schema } from '@/lib/api/types';
import { useFeatures } from '@/components/providers/features-provider';
import { isReading, useRenameAccount } from '@/lib/query/use-accounts';
import { cn } from '@/lib/utils';
import {
  failureText,
  balanceText,
  checkReason,
  dayMonth,
  needsCheck,
  periodLabel,
  readingText,
  TYPE_LABELS,
} from './format';
import { FailedStatementActions } from './statement-actions';

type Group = Schema<'AccountGroupResponse'>;

const TYPES = ['FINTECH', 'BANK', 'SACCO', 'LOAN'] as const;
export const ICONS = { FINTECH: Smartphone, BANK: Landmark, SACCO: PiggyBank, LOAN: Building2 };

export function isNewAccount(account: Account) {
  return !!account.createdFromDocumentId && !account.nameConfirmedAt;
}

type Renaming = { renaming: string | null; onRenaming: (id: string | null) => void };

/** Left out while comparing is off. */
type Compare = { ticked: string[]; onToggle: (id: string) => void };

export function AccountGroups({
  groups,
  renaming,
  onRenaming,
  compare,
}: { groups: Group[]; compare?: Compare } & Renaming) {
  return (
    <div className="grid gap-6 xl:grid-cols-2">
      {TYPES.map((type) => {
        const accounts = groups.find((group) => group.type === type)?.accounts ?? [];
        if (!accounts.length) return null;
        const Icon = ICONS[type];
        // As on the board: SACCO and loan apps share a row on wide screens.
        const full = type === 'FINTECH' || type === 'BANK';
        return (
          <section
            key={type}
            aria-label={TYPE_LABELS[type]}
            className={cn('min-w-0', full && 'xl:col-span-2')}
          >
            <h2 className="mb-3 flex items-center gap-2 text-lg font-semibold">
              <Icon aria-hidden="true" className="size-5 text-muted-foreground" />
              {TYPE_LABELS[type]}
              <span className="text-sm font-normal text-muted-foreground">
                {accounts.length} {accounts.length === 1 ? 'account' : 'accounts'}
              </span>
            </h2>
            <div className={cn('grid gap-4', full && 'md:grid-cols-2')}>
              {accounts.map((account) => (
                <AccountCard
                  key={account.id}
                  account={account}
                  renaming={!!account.id && renaming === account.id}
                  onRenaming={onRenaming}
                  compare={compare}
                />
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}

function AccountCard({
  account,
  renaming,
  onRenaming,
  compare,
}: {
  account: Account;
  renaming: boolean;
  onRenaming: Renaming['onRenaming'];
  compare?: Compare;
}) {
  const { meaning } = useFeatures();
  // The API sends the latest first; the board reads left to right in time.
  const statements = [...(account.statements ?? [])].reverse();
  const latest = account.statements?.[0];
  const isNew = isNewAccount(account);
  const fromGmail = latest?.sourceChannel === 'GMAIL';
  const balance = balanceText(account);
  const Source = fromGmail && !isNew ? Mail : Upload;

  return (
    <article id={`account-${account.id}`} className="flex min-w-0 flex-col gap-4 rounded-xl border bg-card p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          {renaming ? (
            <RenameForm account={account} onDone={() => onRenaming(null)} />
          ) : (
            <div className="flex items-center gap-2">
              <h3 className="truncate text-base font-semibold">{account.displayName}</h3>
              {isNew && <StatusPill tone="brand">NEW</StatusPill>}
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={`Rename ${account.displayName}`}
                onClick={() => onRenaming(account.id ?? null)}
              >
                <Pencil aria-hidden="true" className="size-3.5 text-muted-foreground" />
              </Button>
            </div>
          )}
          <p className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
            <Source aria-hidden="true" className="size-3.5 shrink-0" />
            {isNew
              ? `Created from your ${fromGmail ? 'email' : 'upload'}${account.createdAt ? ` · ${dayMonth(account.createdAt)}` : ''}.${account.nameOnStatement ? ' Name read from the statement.' : ''}`
              : fromGmail
                ? 'From Gmail · read automatically'
                : 'Uploaded by you'}
          </p>
        </div>
        {balance && (
          <div className="text-right">
            <p className="font-semibold tabular-nums">{balance}</p>
            {account.latestClosingDate && (
              <p className="text-xs text-muted-foreground">on {dayMonth(account.latestClosingDate)}</p>
            )}
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs text-muted-foreground">Statements</span>
        {statements.map((statement) => (
          <MonthChip key={statement.id} statement={statement} />
        ))}
      </div>

      {statements.filter(needsCheck).map((statement) => (
        <p key={statement.id} className="flex flex-wrap items-center gap-2 text-xs">
          <StatusPill tone="warning">Needs check</StatusPill>
          <span className="text-muted-foreground">
            {periodLabel(statement) ?? statement.filename}: {checkReason(statement)}
          </span>
        </p>
      ))}

      <div className="flex flex-wrap items-center justify-between gap-3 empty:hidden">
        {compare && account.id && (
          <label className="flex min-h-9 cursor-pointer items-center gap-2 text-sm">
            <input
              type="checkbox"
              className="size-[18px] cursor-pointer accent-[#005d2d]"
              aria-label={`Compare ${account.displayName}`}
              checked={compare.ticked.includes(account.id)}
              onChange={() => compare.onToggle(account.id!)}
            />
            Compare
          </label>
        )}
        {meaning && account.id && (
          <Link
            href={`/statements/accounts/${account.id}`}
            className="ml-auto text-sm font-medium text-primary underline-offset-4 hover:underline"
            aria-label={`Open account ${account.displayName}`}
          >
            Open account
          </Link>
        )}
      </div>
    </article>
  );
}

export function RenameForm({ account, onDone }: { account: Account; onDone: () => void }) {
  const [name, setName] = useState(account.displayName ?? '');
  const [error, setError] = useState<string | null>(null);
  const { mutate, isPending } = useRenameAccount();

  return (
    <form
      className="flex flex-wrap items-center gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        if (!account.id || !name.trim()) return;
        setError(null);
        // Saved even when unchanged: that is how the name is confirmed.
        mutate(
          { id: account.id, name: name.trim() },
          {
            onSuccess: (result) => (result.ok ? onDone() : setError(result.message ?? 'The name could not be saved.')),
            onError: () => setError('The name could not be saved.'),
          },
        );
      }}
    >
      <Input
        aria-label="Account name"
        className="w-52"
        autoFocus
        maxLength={255}
        value={name}
        onChange={(event) => setName(event.target.value)}
      />
      <Button type="submit" size="sm" disabled={isPending || !name.trim()}>
        Save
      </Button>
      <Button type="button" variant="outline" size="sm" disabled={isPending} onClick={onDone}>
        Cancel
      </Button>
      {error && (
        <p role="alert" className="w-full text-xs text-red-700 dark:text-red-300">
          {error}
        </p>
      )}
    </form>
  );
}

function MonthChip({ statement }: { statement: Statement }) {
  const label = periodLabel(statement) ?? statement.filename ?? 'Statement';
  const chip = 'inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3 text-xs';
  if (isReading(statement.status)) {
    return (
      <span className={cn(chip, 'text-muted-foreground')}>
        <strong>{label}</strong>
        {readingText(statement)}
      </span>
    );
  }
  if (statement.status === 'FAILED' || statement.status === 'QUOTA_EXCEEDED') {
    return (
      <span className={cn(chip, 'flex-wrap border-red-300 text-red-700 dark:text-red-300')}>
        <strong>{label}</strong>
        {statement.status === 'FAILED' ? 'couldn’t be read' : 'not read, limit reached'}
        {statement.status === 'FAILED' && failureText(statement.failureReason) && (
          <span>({failureText(statement.failureReason)})</span>
        )}
        <FailedStatementActions statement={statement} />
      </span>
    );
  }
  if (statement.status === 'NEEDS_PASSWORD') {
    return (
      <span className={cn(chip, 'text-muted-foreground')}>
        <strong>{label}</strong>locked
      </span>
    );
  }
  return (
    <Link href={`/statements/${statement.id}`} className={cn(chip, 'hover:bg-muted')}>
      <strong>{label}</strong>
      {statement.extractedTransactions ?? 0}
    </Link>
  );
}
