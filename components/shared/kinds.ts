/**
 * The six kinds of money, plus "Not sure yet". Keys are the backend's
 * `money_kind` values. Colours are those of the canvas, with dark variants.
 * Colour is never the only signal: always show the label next to it.
 */
export const KINDS = {
  INCOME: {
    label: 'Income',
    swatch: 'bg-emerald-600 dark:bg-emerald-400',
    pill: 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950 dark:text-emerald-300',
  },
  SPENDING: {
    label: 'Spending',
    swatch: 'bg-rose-600 dark:bg-rose-400',
    pill: 'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-800 dark:bg-rose-950 dark:text-rose-300',
  },
  SAVED: {
    label: 'Saved',
    swatch: 'bg-blue-600 dark:bg-blue-400',
    pill: 'border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-800 dark:bg-blue-950 dark:text-blue-300',
  },
  LOAN: {
    label: 'Loan',
    swatch: 'bg-orange-600 dark:bg-orange-400',
    pill: 'border-orange-200 bg-orange-50 text-orange-700 dark:border-orange-800 dark:bg-orange-950 dark:text-orange-300',
  },
  GROUP_MONEY: {
    label: 'Group money',
    swatch: 'bg-violet-600 dark:bg-violet-400',
    pill: 'border-violet-200 bg-violet-50 text-violet-700 dark:border-violet-800 dark:bg-violet-950 dark:text-violet-300',
  },
  MOVED: {
    label: 'Moved',
    swatch: 'bg-[#b5aeb0] dark:bg-neutral-400',
    pill: 'border-[#cfcbcc] bg-[#efeeee] text-[#3f383a] dark:border-neutral-600 dark:bg-neutral-800 dark:text-neutral-200',
  },
  NOT_SURE: {
    label: 'Not sure yet',
    swatch: 'bg-amber-500 dark:bg-amber-400',
    pill: 'border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-700 dark:bg-amber-950 dark:text-amber-300',
  },
} as const;

export type MoneyKind = keyof typeof KINDS;
