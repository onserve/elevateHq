import { ChevronRight, type LucideIcon } from 'lucide-react';
import Link from 'next/link';
import { cn } from '@/lib/utils';

export interface BreadcrumbItem {
  label: string;
  /** Left out for a step with no page of its own, such as an account type. */
  href?: string;
  icon?: LucideIcon;
}

/**
 * The trail to the current page. A last item without an `href` is the current
 * page; with one it stays a link, as in a lone link back to the parent page.
 */
export function Breadcrumb({ items, className }: { items: BreadcrumbItem[]; className?: string }) {
  return (
    <nav aria-label="Breadcrumb" className={cn('text-[13px] text-muted-foreground', className)}>
      <ol className="flex flex-wrap items-center gap-1.5">
        {items.map(({ label, href, icon: Icon }, index) => {
          const current = index === items.length - 1 && !href;
          const content = (
            <>
              {Icon && <Icon aria-hidden="true" className="size-3.5" />}
              {label}
            </>
          );
          const itemClass = cn(
            'inline-flex min-h-9 items-center gap-1.5',
            current && 'font-medium text-foreground',
          );
          return (
            <li key={`${index}-${label}`} className="inline-flex items-center gap-1.5">
              {index > 0 && <ChevronRight aria-hidden="true" className="size-3" />}
              {href ? (
                <Link href={href} className={cn(itemClass, 'hover:text-foreground')}>
                  {content}
                </Link>
              ) : (
                <span className={itemClass} aria-current={current ? 'page' : undefined}>
                  {content}
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
