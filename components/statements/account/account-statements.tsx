'use client';

import { ArrowRight, CircleCheck } from 'lucide-react';
import Link from 'next/link';
import { formatMoney } from '@/components/shared/money';
import { StatusPill } from '@/components/shared/status-pill';
import type { AccountPage, Statement } from '@/lib/api/service/account-service';
import type { Schema } from '@/lib/api/types';
import { isReading } from '@/lib/query/use-accounts';
import { checkReason, dayMonth, needsCheck, periodTitle, readingText } from '../format';
import { FailedStatementActions } from '../statement-actions';

const HEADS = ['Statement', 'Lines read', 'Given meaning', 'Status', 'In', 'Out', 'Closing', 'Open'];
const RIGHT = new Set(['In', 'Out', 'Closing']);

export function AccountStatements({ page }: { page: AccountPage }) {
  const statements = page.account?.statements ?? [];
  return (
    <section aria-label="Statements on this account" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-lg font-bold">Statements on this account</h2>
        <p className="text-[13px] text-muted-foreground">Open one to give its lines meaning.</p>
      </div>
      {statements.length === 0 ? (
        <p className="rounded-xl border bg-card p-4 text-sm text-muted-foreground">No statements on this account.</p>
      ) : (
        <div className="overflow-x-auto rounded-xl border bg-card">
          <table className="w-full min-w-[980px] text-sm">
            <thead>
              <tr className="border-b bg-muted">
                {HEADS.map((head) => (
                  <th
                    key={head}
                    scope="col"
                    className={`h-11 px-3 text-xs font-bold tracking-wider text-muted-foreground uppercase ${RIGHT.has(head) ? 'text-right' : 'text-left'}`}
                  >
                    {head === 'Open' ? <span className="sr-only">Open</span> : head}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {statements.map((statement) => (
                <Row
                  key={statement.id}
                  statement={statement}
                  money={page.money?.find((m) => m.statementId === statement.id)}
                />
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function Row({ statement, money }: { statement: Statement; money?: Schema<'AccountStatementMoney'> }) {
  const unread =
    isReading(statement.status) ||
    ['FAILED', 'QUOTA_EXCEEDED', 'NEEDS_PASSWORD'].includes(statement.status ?? '');
  const lines = money?.lines ?? 0;
  const imported = money?.importedLines ?? 0;
  const waiting = money?.linesToReview ?? 0;
  const confidence = statement.confidenceScore;
  const name = periodTitle(statement) ?? statement.filename ?? 'Statement';
  const number = (value: number | undefined) =>
    unread || value == null ? '—' : formatMoney(value, { currency: false });
  const source = statement.sourceChannel === 'GMAIL' ? 'From Gmail' : 'Uploaded';
  const cell = 'px-3 py-2.5';
  const figure = `${cell} text-right whitespace-nowrap tabular-nums`;

  return (
    <tr className="border-b last:border-0">
      <th scope="row" className={`${cell} text-left font-normal`}>
        <span className="block font-bold">{name}</span>
        <span className="block text-xs text-muted-foreground">
          {source}
          {statement.uploadedDate && ` · ${dayMonth(statement.uploadedDate)}`}
        </span>
      </th>
      <td className={cell}>
        {unread ? '—' : lines}
        {!unread && confidence != null && (
          <span className="text-muted-foreground"> · {Math.round(confidence <= 1 ? confidence * 100 : confidence)}%</span>
        )}
      </td>
      <td className={cell}>
        {unread || !lines ? (
          '—'
        ) : (
          <div className="flex items-center gap-2.5">
            <span
              role="img"
              aria-label={`${imported} of ${lines} lines given meaning`}
              className="flex h-2 min-w-20 flex-1 overflow-hidden rounded bg-muted-foreground/20"
            >
              <span className="bg-[#005d2d] dark:bg-[#a9d5bd]" style={{ width: `${(imported / lines) * 100}%` }} />
            </span>
            <span className="text-[13px] whitespace-nowrap">
              {imported} of {lines}
            </span>
          </div>
        )}
      </td>
      <td className={cell}>
        <div className="flex flex-col items-start gap-1">
          {isReading(statement.status) ? (
            <StatusPill tone="info">{readingText(statement)}</StatusPill>
          ) : statement.status === 'NEEDS_PASSWORD' ? (
            <StatusPill tone="warning">Locked</StatusPill>
          ) : statement.status === 'FAILED' || statement.status === 'QUOTA_EXCEEDED' ? (
            <>
              <StatusPill tone="danger">
                {statement.status === 'FAILED' ? 'Couldn’t be read' : 'Not read, limit reached'}
              </StatusPill>
              <FailedStatementActions statement={statement} />
            </>
          ) : waiting > 0 ? (
            <StatusPill tone="warning">{waiting} to review</StatusPill>
          ) : lines > 0 && imported === lines ? (
            <StatusPill tone="success">
              <CircleCheck aria-hidden="true" className="size-3" />
              All imported
            </StatusPill>
          ) : (
            <StatusPill>Processed</StatusPill>
          )}
          {needsCheck(statement) && (
            <span title={checkReason(statement)}>
              <StatusPill tone="warning">Needs check</StatusPill>
            </span>
          )}
        </div>
      </td>
      <td className={figure}>{number(money?.totalIn)}</td>
      <td className={figure}>{number(money?.totalOut)}</td>
      <td className={`${figure} font-semibold`}>{number(statement.closingBalance)}</td>
      <td className={`${cell} text-right`}>
        {!unread && (
          <Link
            href={`/statements/${statement.id}`}
            aria-label={`${waiting > 0 ? 'Review' : 'Open'} ${name}`}
            className="inline-flex min-h-11 items-center gap-1 text-[13px] font-medium text-primary"
          >
            {waiting > 0 ? 'Review' : 'Open'}
            <ArrowRight aria-hidden="true" className="size-3.5" />
          </Link>
        )}
      </td>
    </tr>
  );
}
