import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

const tones = {
  success: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300',
  warning: 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300',
  info: 'bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300',
  danger: 'bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300',
  neutral: 'bg-[#efeeee] text-[#3f383a] dark:bg-neutral-800 dark:text-neutral-200',
  /** The app's green, for labels such as "Fintech" or "New". */
  brand: 'bg-[#e6efea] text-[#005d2d] dark:bg-[#005d2d]/40 dark:text-[#a9d5bd]',
  /** For something that hasn't happened, such as "Not yet". */
  outline: 'border border-border bg-background text-muted-foreground',
} as const;

export type StatusTone = keyof typeof tones;

interface StatusPillProps {
  /** The words are the status: the tone only supports them. */
  children: ReactNode;
  tone?: StatusTone;
  className?: string;
}

/** A small rounded label such as "Processed", "Reading" or "10 to review". */
export function StatusPill({ children, tone = 'neutral', className }: StatusPillProps) {
  return (
    <span
      data-tone={tone}
      className={cn(
        'inline-flex w-fit items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold [&>svg]:size-3',
        tones[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}
