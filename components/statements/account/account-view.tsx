'use client';

import { ArrowLeft, ArrowRight, CircleAlert, CircleCheck, CircleHelp, Mail, Pencil, Upload } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { Breadcrumb } from '@/components/shared/breadcrumb';
import { LoadingState } from '@/components/shared/loading-state';
import { StatusPill } from '@/components/shared/status-pill';
import { Button } from '@/components/ui/button';
import type { AccountPage } from '@/lib/api/service/account-service';
import { useAccount } from '@/lib/query/use-accounts';
import { ICONS, RenameForm } from '../account-groups';
import { balanceText, dayMonth, periodTitle, TYPE_LABELS } from '../format';
import { AccountAbout } from './account-about';
import { AccountChart } from './account-chart';
import { AccountStatements } from './account-statements';
import { FoundAcross } from './found-across';

const CARD = 'rounded-xl border bg-card shadow-sm';

export function AccountView({ accountId, rename }: { accountId: string; rename?: boolean }) {
  const { data: page, isPending, isError, refetch } = useAccount(accountId);

  if (isPending) return <LoadingState label="Loading the account" />;
  const account = page?.account;
  // A failed background refetch keeps what was already loaded.
  if (!page || !account) {
    return (
      <div className="flex flex-col items-start gap-3 p-8">
        <p role="alert">{isError ? 'The account could not be loaded.' : 'This account was not found.'}</p>
        {isError && (
          <Button variant="outline" onClick={() => refetch()}>
            Try again
          </Button>
        )}
        <Breadcrumb items={[{ label: 'Statements', href: '/statements', icon: ArrowLeft }]} />
      </div>
    );
  }

  const statements = account.statements ?? [];
  const next = statements.find((s) => s.id === page.nextToReview);
  const nextMoney = page.money?.find((m) => m.statementId === page.nextToReview);
  const nextName = next ? (periodTitle(next) ?? next.filename ?? 'One statement') : null;
  const waiting = nextMoney?.linesToReview ?? 0;

  return (
    <div className="mx-auto flex min-h-full w-full max-w-[1180px] flex-col gap-5 p-4 pb-10 md:px-8 md:py-6">
      <Breadcrumb
        items={[
          { label: 'Statements', href: '/statements', icon: ArrowLeft },
          ...(account.type ? [{ label: TYPE_LABELS[account.type] }] : []),
          { label: account.displayName ?? 'Account' },
        ]}
      />
      <Header page={page} rename={rename} />
      {next && waiting > 0 && (
        <div className="flex flex-wrap items-center gap-3 rounded-[10px] border border-amber-200 bg-amber-50 py-3 pr-3 pl-4 dark:border-amber-800 dark:bg-amber-950">
          <CircleHelp aria-hidden="true" className="size-[18px] text-amber-700 dark:text-amber-300" />
          <p className="min-w-0 flex-[1_1_360px] text-sm">
            <strong>
              {nextName} has {waiting === 1 ? '1 line' : `${waiting} lines`} to review.
            </strong>{' '}
            They count in Finance once you agree with them and import them.
          </p>
          <Button asChild className="bg-amber-700 text-white hover:bg-amber-800">
            <Link href={`/statements/${next.id}`}>
              Review {nextName}
              <ArrowRight aria-hidden="true" />
            </Link>
          </Button>
        </div>
      )}
      {statements.length > 0 && <AccountChart page={page} />}
      <AccountStatements page={page} />
      <FoundAcross accountId={accountId} />
      <AccountAbout page={page} />
    </div>
  );
}

/** "Sept to Nov", or with both years when they differ. */
function monthSpan(from: string, to: string) {
  const format = (iso: string, year: boolean) =>
    new Intl.DateTimeFormat('en-GB', { month: 'short', year: year ? 'numeric' : undefined, timeZone: 'UTC' }).format(
      new Date(iso),
    );
  if (from.slice(0, 7) === to.slice(0, 7)) return format(to, false);
  const years = from.slice(0, 4) !== to.slice(0, 4);
  return `${format(from, years)} to ${format(to, years)}`;
}

function Header({ page, rename = false }: { page: AccountPage; rename?: boolean }) {
  const account = page.account!;
  const [renaming, setRenaming] = useState(rename);
  const statements = account.statements ?? [];
  const Icon = ICONS[account.type ?? 'BANK'];
  const byGmail = (page.senders?.length ?? 0) > 0;
  const Source = byGmail ? Mail : Upload;
  const first = statements
    .map((s) => s.uploadedDate)
    .filter((d): d is string => !!d)
    .sort()[0];
  const balance = balanceText(account);
  const { from, to } = page.continuity ?? {};
  const span = from && to ? monthSpan(from, to) : null;
  const tiles = [
    balance && [
      account.latestClosingDate ? `Balance on ${dayMonth(account.latestClosingDate)}` : 'Balance',
      balance,
    ],
    ['Statements', span ? `${statements.length}, ${span}` : `${statements.length}`],
    ['Lines read', (page.lines ?? 0).toLocaleString('en-US')],
    ['Given meaning', `${(page.importedLines ?? 0).toLocaleString('en-US')} of ${(page.lines ?? 0).toLocaleString('en-US')}`],
  ].filter((t): t is string[] => !!t);

  return (
    <section className={`${CARD} flex flex-col gap-4 px-6 py-5`}>
      <div className="flex flex-wrap items-start justify-between gap-x-8 gap-y-5">
        <div className="flex min-w-0 flex-[1_1_420px] items-start gap-4">
          <span className="rounded-xl bg-[#e6efea] p-3 text-[#005d2d] dark:bg-[#005d2d]/40 dark:text-[#a9d5bd]">
            <Icon aria-hidden="true" className="size-7" />
          </span>
          <div className="min-w-0">
            {renaming ? (
              <RenameForm account={account} onDone={() => setRenaming(false)} />
            ) : (
              <div className="flex items-center gap-1">
                <h1 className="text-[26px] leading-[34px] font-bold [overflow-wrap:anywhere]">{account.displayName}</h1>
                <Button variant="ghost" size="icon" aria-label="Rename this account" onClick={() => setRenaming(true)}>
                  <Pencil aria-hidden="true" className="size-4 text-muted-foreground" />
                </Button>
              </div>
            )}
            <p className="mt-1 mb-2.5 flex flex-wrap items-center gap-1.5 text-[13px] text-muted-foreground">
              {account.type && <StatusPill tone="brand">{TYPE_LABELS[account.type]}</StatusPill>}
              <Source aria-hidden="true" className="size-3.5" />
              {byGmail ? 'Statements arrive by Gmail and are read automatically' : 'Statements are uploaded by you'}
              {first && ` · first statement ${dayMonth(first)}`}
            </p>
            <Continuity page={page} span={span} />
          </div>
        </div>
        <Button asChild size="lg">
          <Link href="/statements/upload">
            <Upload aria-hidden="true" />
            Upload a statement
          </Link>
        </Button>
      </div>
      <dl className="flex flex-wrap gap-4 border-t pt-4">
        {tiles.map(([name, value]) => (
          <div key={name} className="flex-[1_1_120px]">
            <dt className="text-xs text-muted-foreground">{name}</dt>
            <dd className="mt-0.5 text-lg font-bold tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function Continuity({ page, span }: { page: AccountPage; span: string | null }) {
  const { daysJoinUp, balancesJoinUp, missingDays = [], balanceBreaks = [], statementsWithoutPeriod = 0 } =
    page.continuity ?? {};
  const name = (id: string | undefined) => {
    const statement = page.account?.statements?.find((s) => s.id === id);
    return statement ? (periodTitle(statement) ?? statement.filename ?? 'a statement') : 'a statement';
  };
  const lines: { ok: boolean; text: string }[] = [];
  if (daysJoinUp === true) lines.push({ ok: true, text: `${span ? `${span} joins up, ` : ''}no missing days` });
  for (const gap of missingDays) {
    if (!gap.from || !gap.to) continue;
    const days = gap.from === gap.to ? dayMonth(gap.from) : `${dayMonth(gap.from)} to ${dayMonth(gap.to)}`;
    lines.push({ ok: false, text: `Missing: ${days}` });
  }
  if (missingDays.length > 0 && statementsWithoutPeriod > 0) {
    lines.push({ ok: false, text: 'A statement with no dates on it may cover missing days' });
  }
  if (balancesJoinUp === true) lines.push({ ok: true, text: 'Each closing balance is the next opening' });
  for (const gap of balanceBreaks) {
    lines.push({
      ok: false,
      text: `The balances don’t join up between ${name(gap.statementId)} and ${name(gap.nextStatementId)}`,
    });
  }
  if (!lines.length) return null;

  return (
    <ul className="flex flex-wrap gap-x-5 gap-y-2">
      {lines.map(({ ok, text }) => {
        const Icon = ok ? CircleCheck : CircleAlert;
        return (
          <li
            key={text}
            className={`inline-flex items-center gap-1.5 text-[13px] ${ok ? 'text-green-700 dark:text-green-400' : 'text-amber-800 dark:text-amber-300'}`}
          >
            <Icon aria-hidden="true" className="size-3.5 shrink-0" />
            {text}
          </li>
        );
      })}
    </ul>
  );
}
