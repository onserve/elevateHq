import { cn } from '@/lib/utils';
import { KINDS, type MoneyKind } from './kinds';

/** What a transaction is: a square swatch and the kind's name. */
export function KindPill({ kind, className }: { kind: MoneyKind; className?: string }) {
  const { label, pill, swatch } = KINDS[kind];
  return (
    <span
      data-kind={kind}
      className={cn(
        'inline-flex w-fit items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-semibold',
        pill,
        className,
      )}
    >
      <span aria-hidden="true" className={cn('size-2 rounded-[2px]', swatch)} />
      {label}
    </span>
  );
}
