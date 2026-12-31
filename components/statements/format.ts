import { formatMoney } from '@/components/shared/money';
import type { Account, Statement } from '@/lib/api/service/account-service';

export const TYPE_LABELS = {
  FINTECH: 'Fintech',
  BANK: 'Banks',
  SACCO: 'SACCO apps',
  LOAN: 'Loan apps',
} as const;

// A date without a time is read as UTC, so it is formatted in UTC too.
function format(iso: string, options: Intl.DateTimeFormatOptions) {
  const dateOnly = iso.length === 10;
  return new Intl.DateTimeFormat('en-GB', { ...options, timeZone: dateOnly ? 'UTC' : undefined }).format(
    new Date(iso),
  );
}

/** "30 Nov" */
export function dayMonth(iso: string) {
  return format(iso, { day: 'numeric', month: 'short' });
}

/** "Nov", or "Sep–Nov" for a statement over several months. Null before the dates are read. */
export function periodLabel({ periodStart, periodEnd }: Statement): string | null {
  const end = periodEnd ?? periodStart;
  if (!end) return null;
  const short = (iso: string) => format(iso, { month: 'short' });
  const first = short(periodStart ?? end);
  const last = short(end);
  // Two statements a year apart would otherwise look the same.
  const year = end.slice(0, 4) === String(new Date().getFullYear()) ? '' : ` ${end.slice(0, 4)}`;
  return `${first === last ? last : `${first}–${last}`}${year}`;
}

export function balanceText(account: Account) {
  const amount = account.latestClosingBalance;
  if (amount == null) return null;
  if (!account.currency || account.currency === 'KES') return formatMoney(amount);
  return `${account.currency} ${formatMoney(amount, { currency: false })}`;
}

/** "Reading page 2 of 4", or "Reading" before the pages are counted. */
export function readingText({ pagesRead, pagesTotal }: { pagesRead?: number; pagesTotal?: number }) {
  if (!pagesTotal) return 'Reading';
  return `Reading page ${Math.min((pagesRead ?? 0) + 1, pagesTotal)} of ${pagesTotal}`;
}

export function needsCheck(statement: Statement) {
  return statement.readingCheckStatus === 'NEEDS_CHECK' || statement.readingCheckStatus === 'FAILED';
}

/** Says the balances don't add up only when a check really failed (`ok: false`). */
export function checkReason(statement: Statement) {
  const detail = (ok: boolean | null) =>
    // A check that could not run has no `ok`, or a null one.
    statement.readingCheck?.find((check) => (check.ok ?? null) === ok && check.detail)?.detail;
  return detail(false) ?? detail(null) ?? 'This statement could not be fully checked.';
}

const FAILURES = {
  FILE_MISSING: 'the file is missing',
  NO_TEXT: 'no text could be read from it',
  READER_UNAVAILABLE: 'the reader was unavailable',
  UNEXPECTED: 'something went wrong',
} as const;

/** Why a file was not read, or null when the backend did not say. */
export function failureText(reason: keyof typeof FAILURES | undefined) {
  return reason ? FAILURES[reason] : null;
}

/** "November 2026", or "September 2026 – November 2026". Null before the dates are read. */
export function periodTitle({ periodStart, periodEnd }: Statement): string | null {
  const month = (iso: string) => format(iso, { month: 'long', year: 'numeric' });
  const end = periodEnd ?? periodStart;
  if (!end) return null;
  const first = month(periodStart ?? end);
  return first === month(end) ? first : `${first} – ${month(end)}`;
}
