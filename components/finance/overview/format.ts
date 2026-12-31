import { formatMoney } from '@/components/shared/money';

const long = new Intl.DateTimeFormat('en-GB', { month: 'long', timeZone: 'UTC' });
const short = new Intl.DateTimeFormat('en-GB', { month: 'short', timeZone: 'UTC' });
const first = (month: string) => new Date(`${month}-01T00:00:00Z`);

export const monthName = (month: string) => long.format(first(month));
export const monthShort = (month: string) => short.format(first(month));
export const amount = (value: number) => formatMoney(value, { currency: false });

/** "a", "a and b", "a, b and c". */
export const listed = (words: string[]) =>
  words.length > 1 ? `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}` : (words[0] ?? '');

export const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** What owed can be set against: nothing when interest, fees or charges may be inside it. */
export function comparableBorrowed({
  borrowed,
  owed,
  interestRate,
  feeAmount,
}: {
  borrowed?: number | null;
  owed?: number | null;
  interestRate?: number | null;
  feeAmount?: number | null;
}) {
  if (borrowed == null || interestRate || feeAmount) return null;
  return owed != null && owed > borrowed ? null : borrowed;
}
