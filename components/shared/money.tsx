import { cn } from '@/lib/utils';

export interface FormatMoneyOptions {
  /** Fixed number of decimals. Left out: cents are shown only when there are any. */
  decimals?: 0 | 2;
  /** Prefix "KES". Turn off where a column heading already says it. Default true. */
  currency?: boolean;
  /** Also mark positive amounts with "+". Negative amounts are always marked. */
  signed?: boolean;
}

/** An amount in Kenyan shillings, e.g. "KES 125,500" or "−KES 1,250.50". */
export function formatMoney(amount: number, options: FormatMoneyOptions = {}): string {
  const { decimals, currency = true, signed = false } = options;
  const digits = decimals ?? (Math.round(Math.abs(amount) * 100) % 100 === 0 ? 0 : 2);
  const number = Math.abs(amount).toLocaleString('en-US', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
  // An amount that rounds to nothing carries no sign.
  const isZero = !/[1-9]/.test(number);
  const sign = isZero ? '' : amount < 0 ? '−' : signed ? '+' : '';
  return `${sign}${currency ? 'KES ' : ''}${number}`;
}

interface MoneyProps extends FormatMoneyOptions {
  /** A missing amount shows as a dash, never as zero. */
  amount: number | null | undefined;
  className?: string;
}

/** A money figure with digits that line up in columns. */
export function Money({ amount, className, ...options }: MoneyProps) {
  return (
    <span className={cn('whitespace-nowrap tabular-nums', className)}>
      {amount == null || !Number.isFinite(amount) ? '—' : formatMoney(amount, options)}
    </span>
  );
}
