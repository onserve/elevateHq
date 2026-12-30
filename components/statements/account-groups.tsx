import { Building2, Landmark, Mail, PiggyBank, Smartphone, Upload } from 'lucide-react';
import Link from 'next/link';
import { StatusPill } from '@/components/shared/status-pill';
import type { Account, Statement } from '@/lib/api/service/account-service';
import type { Schema } from '@/lib/api/types';
import { isReading } from '@/lib/query/use-accounts';
import { cn } from '@/lib/utils';
import {
  balanceText,
  checkReason,
  dayMonth,
  needsCheck,
  periodLabel,
  readingText,
  TYPE_LABELS,
} from './format';

type Group = Schema<'AccountGroupResponse'>;

const TYPES = ['FINTECH', 'BANK', 'SACCO', 'LOAN'] as const;
const ICONS = { FINTECH: Smartphone, BANK: Landmark, SACCO: PiggyBank, LOAN: Building2 };

export function isNewAccount(account: Account) {
  return !!account.createdFromDocumentId && !account.nameConfirmedAt;
}

export function AccountGroups({ groups }: { groups: Group[] }) {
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
                <AccountCard key={account.id} account={account} />
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}

function AccountCard({ account }: { account: Account }) {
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
          <div className="flex items-center gap-2">
            <h3 className="truncate text-base font-semibold">{account.displayName}</h3>
            {isNew && <StatusPill tone="brand">NEW</StatusPill>}
          </div>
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
    </article>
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
      <span className={cn(chip, 'border-red-300 text-red-700 dark:text-red-300')}>
        <strong>{label}</strong>
        {statement.status === 'FAILED' ? 'couldn’t be read' : 'not read, limit reached'}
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
