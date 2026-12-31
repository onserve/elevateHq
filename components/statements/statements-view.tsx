'use client';

import { CheckCircle2, FileText, Loader2, Lock, Mail, Upload } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { PageHeader } from '@/components/shared/page-header';
import { EmptyState } from '@/components/shared/empty-state';
import { LoadingState } from '@/components/shared/loading-state';
import { StatusPill } from '@/components/shared/status-pill';
import { Button } from '@/components/ui/button';
import type { Account, Statement } from '@/lib/api/service/account-service';
import type { ApiData, Schema } from '@/lib/api/types';
import { isReading, useAccounts } from '@/lib/query/use-accounts';
import { useGoogleStatus } from '@/lib/query/use-integration';
import { timeAgo } from '@/lib/time-ago';
import { useFeatures } from '@/components/providers/features-provider';
import { AccountGroups, isNewAccount } from './account-groups';
import { CompareBar } from './compare';
import { checkReason, dayMonth, failureText, needsCheck, readingText, TYPE_LABELS } from './format';
import { OtherDocuments } from './other-documents';
import { DeleteStatement, FailedStatementActions, UnlockStatement } from './statement-actions';

/** How long a new account's first statement counts as "just uploaded". */
const RECENT_MS = 7 * 24 * 60 * 60 * 1000;

type Filed = { statement: Statement; account?: Account; type?: Schema<'AccountGroupResponse'>['type'] };

function flatten(data: ApiData<'getAccounts'>): Filed[] {
  return [
    ...(data.groups ?? []).flatMap((group) =>
      (group.accounts ?? []).flatMap((account) =>
        (account.statements ?? []).map((statement) => ({ statement, account, type: group.type })),
      ),
    ),
    ...(data.statementsWithoutAccount ?? []).map((statement) => ({ statement })),
  ];
}

/** `compare` holds account ids ticked on arrival, from the address. */
export function StatementsView({ compare = [] }: { compare?: string[] }) {
  const { data, isPending, isError, refetch } = useAccounts();
  const google = useGoogleStatus();
  const connected = google.data?.status === 'CONNECTED';
  const checked = google.data?.lastCheckedAt;
  // Kept here: the refused file is deleted, so the banner that asked for it goes away.
  const [notice, setNotice] = useState<string | null>(null);

  return (
    <div className="mx-auto flex min-h-full max-w-[1180px] flex-col gap-6 p-4 sm:p-8">
      <PageHeader
        title="Statements"
        subtitle="Every statement, filed under its account. Accounts are grouped by type."
        actions={
          <>
            {google.data && (
              <Button asChild variant="outline" size="lg">
                <Link href="/settings/email">
                  <Mail aria-hidden="true" />
                  {connected
                    ? `Gmail connected${checked ? ` · checked ${timeAgo(checked)}` : ''}`
                    : 'Connect Gmail'}
                </Link>
              </Button>
            )}
            <Button asChild size="lg">
              <Link href="/statements/upload">
                <Upload aria-hidden="true" />
                Upload a statement
              </Link>
            </Button>
          </>
        }
      />

      {notice && (
        <div role="alert" className="flex flex-wrap items-center gap-3 rounded-xl border border-amber-300 p-4 text-sm">
          <p className="min-w-0 flex-1">{notice}</p>
          <Button variant="outline" onClick={() => setNotice(null)}>
            Dismiss
          </Button>
        </div>
      )}

      {isPending ? (
        <LoadingState label="Loading your statements…" />
      ) : isError ? (
        <div role="alert" className="flex flex-wrap items-center gap-3 rounded-xl border p-4 text-sm">
          Your statements could not be loaded.
          <Button variant="outline" onClick={() => refetch()}>
            Reload
          </Button>
        </div>
      ) : (
        <Accounts data={data} compare={compare} onRefused={setNotice} />
      )}

      <OtherDocuments onRefused={setNotice} />
    </div>
  );
}

function Accounts({
  data,
  compare,
  onRefused,
}: {
  data: ApiData<'getAccounts'>;
  compare: string[];
  onRefused: (message: string) => void;
}) {
  const [now] = useState(() => Date.now());
  const [renaming, setRenaming] = useState<string | null>(null);
  const all = flatten(data);
  const { overview } = useFeatures();
  const [ticked, setTicked] = useState(compare);
  const [open, setOpen] = useState(compare.length > 1);
  // In page order, and only accounts that still exist.
  const picked = (data.groups ?? [])
    .flatMap((group) => group.accounts ?? [])
    .filter((account) => account.id && ticked.includes(account.id));
  const reading = all.filter(({ statement }) => isReading(statement.status));
  const created = all.filter(
    ({ statement, account }) =>
      account &&
      isNewAccount(account) &&
      account.createdFromDocumentId === statement.id &&
      statement.status === 'COMPLETED' &&
      statement.uploadedDate &&
      now - new Date(statement.uploadedDate).getTime() < RECENT_MS,
  );
  const locked = all.filter(({ statement }) => statement.status === 'NEEDS_PASSWORD');
  const unfiled = (data.statementsWithoutAccount ?? []).filter(
    (statement) => !isReading(statement.status) && statement.status !== 'NEEDS_PASSWORD',
  );

  if (!all.length) {
    return (
      <EmptyState
        icon={FileText}
        title="No statements yet"
        description="Upload a statement and it is filed under its account."
      />
    );
  }

  return (
    <>
      {(reading.length > 0 || created.length > 0) && (
        <section aria-label="Just uploaded" className="rounded-xl border bg-card p-4">
          <h2 className="mb-2 text-base font-semibold">Just uploaded</h2>
          <ul className="divide-y">
            {reading.map(({ statement, account }) => (
              <li key={statement.id} className="flex flex-wrap items-center gap-3 py-3">
                <Loader2
                  aria-hidden="true"
                  className="size-5 animate-spin text-muted-foreground motion-reduce:animate-none"
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{statement.filename}</p>
                  <p className="text-xs text-muted-foreground">
                    {readingText(statement)}. It goes under {account?.displayName ?? 'its account'} when
                    it’s done, usually in a few minutes.
                  </p>
                </div>
                <StatusPill tone="info">Reading</StatusPill>
              </li>
            ))}
            {created.map(({ statement, account, type }) => (
              <li key={statement.id} className="flex flex-wrap items-center gap-3 py-3">
                <CheckCircle2 aria-hidden="true" className="size-5 text-emerald-600" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{statement.filename}</p>
                  <p className="text-xs text-muted-foreground">
                    Done. The statement names an account you didn’t have, so we created{' '}
                    <strong>{account?.displayName}</strong>
                    {type ? ` under ${TYPE_LABELS[type]}` : ''}.
                  </p>
                </div>
                <a
                  href={`#account-${account?.id}`}
                  className="text-sm font-medium text-primary underline-offset-4 hover:underline"
                  onClick={() => setRenaming(account?.id ?? null)}
                >
                  Check the name
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}

      {locked.map(({ statement }) => (
        <div key={statement.id} className="flex flex-wrap items-center gap-3 rounded-xl border border-amber-300 p-4 text-sm">
          <Lock aria-hidden="true" className="size-5 text-amber-700" />
          <p className="min-w-0 flex-1">
            <strong>{statement.filename} is locked.</strong>
            {statement.sourceChannel === 'GMAIL' &&
              ` It came by email${statement.uploadedDate ? ` on ${dayMonth(statement.uploadedDate)}` : ''} ${
                statement.senderEmail ? `from ${statement.senderEmail}` : 'from a sender that is not known'
              }.`}
          </p>
          {statement.sourceChannel === 'GMAIL' && (
            <Button asChild>
              <Link href="/settings/email">Set up this sender</Link>
            </Button>
          )}
          <UnlockStatement statement={statement} onRefused={onRefused} />
          <DeleteStatement statement={statement} />
        </div>
      ))}

      {overview && (
        <CompareBar
          picked={picked}
          open={open}
          onOpen={() => setOpen(true)}
          onClear={() => {
            setTicked([]);
            setOpen(false);
          }}
        />
      )}

      <AccountGroups
        groups={data.groups ?? []}
        renaming={renaming}
        onRenaming={setRenaming}
        compare={
          overview
            ? {
                ticked,
                onToggle: (id) =>
                  setTicked((ids) => (ids.includes(id) ? ids.filter((other) => other !== id) : [...ids, id])),
              }
            : undefined
        }
      />

      {unfiled.length > 0 && (
        <section aria-label="Not filed under an account">
          <h2 className="mb-3 text-lg font-semibold">Not filed under an account</h2>
          <ul className="divide-y rounded-xl border bg-card">
            {unfiled.map((statement) => (
              <li key={statement.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm">
                {statement.status === 'FAILED' || statement.status === 'QUOTA_EXCEEDED' ? (
                  <>
                    <span className="font-medium">{statement.filename}</span>
                    <span className="flex flex-wrap items-center gap-2">
                      <StatusPill tone="danger">
                        {statement.status === 'FAILED' ? 'Couldn’t be read' : 'Not read, limit reached'}
                      </StatusPill>
                      {statement.status === 'FAILED' && failureText(statement.failureReason) && (
                        <span className="text-xs text-muted-foreground">{failureText(statement.failureReason)}</span>
                      )}
                      <FailedStatementActions statement={statement} />
                    </span>
                  </>
                ) : (
                  <Link href={`/statements/${statement.id}`} className="font-medium underline-offset-4 hover:underline">
                    {statement.filename}
                  </Link>
                )}
                {needsCheck(statement) && (
                  <span className="flex w-full flex-wrap items-center gap-2 text-xs">
                    <StatusPill tone="warning">Needs check</StatusPill>
                    <span className="text-muted-foreground">{checkReason(statement)}</span>
                  </span>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
