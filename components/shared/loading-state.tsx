import { Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';

/** A spinner with words, announced to screen readers. */
export function LoadingState({
  label = 'Loading…',
  className,
}: {
  label?: string;
  className?: string;
}) {
  return (
    <div
      role="status"
      className={cn(
        'flex items-center justify-center gap-2 px-6 py-10 text-sm text-muted-foreground',
        className,
      )}
    >
      <Loader2 aria-hidden="true" className="size-5 animate-spin motion-reduce:animate-none" />
      <span>{label}</span>
    </div>
  );
}
