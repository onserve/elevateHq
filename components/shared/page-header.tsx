import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

/** Title sizes used on the canvas, in pixels, with their line heights. */
const titleSizes = {
  22: 'text-[22px] leading-[30px]',
  24: 'text-2xl',
  26: 'text-[26px] leading-[34px]',
  30: 'text-3xl tracking-tight',
  36: 'text-4xl',
} as const;

export type PageTitleSize = keyof typeof titleSizes;

interface PageHeaderProps {
  title: ReactNode;
  subtitle?: ReactNode;
  /** Buttons or links shown on the right; they wrap below the title on narrow screens. */
  actions?: ReactNode;
  /** Title size in pixels. Most pages use 30. */
  titleSize?: PageTitleSize;
  className?: string;
}

/** The title block at the top of a signed-in page. */
export function PageHeader({
  title,
  subtitle,
  actions,
  titleSize = 30,
  className,
}: PageHeaderProps) {
  return (
    <div className={cn('flex flex-wrap items-end justify-between gap-4', className)}>
      <div className="min-w-0 flex-[1_1_420px]">
        <h1 className={cn('font-bold text-foreground', titleSizes[titleSize])}>{title}</h1>
        {subtitle && (
          <p className="mt-1 text-[15px] leading-snug text-muted-foreground">{subtitle}</p>
        )}
      </div>
      {actions && <div className="flex flex-wrap gap-2.5">{actions}</div>}
    </div>
  );
}
