import { ArrowRight } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';

export function Card({ id, title, href, link, children }: {
  id: string;
  title: string;
  href: string;
  link: string;
  children: ReactNode;
}) {
  return (
    <section aria-labelledby={id} className="rounded-xl border bg-card px-6 py-5 shadow-sm">
      <div className="flex items-center justify-between gap-3">
        <h2 id={id} className="text-[17px] font-bold">
          {title}
        </h2>
        <Link href={href} className="inline-flex min-h-11 items-center gap-1 text-[13px] font-medium underline">
          {link}
          <ArrowRight aria-hidden="true" className="size-3.5" />
        </Link>
      </div>
      {children}
    </section>
  );
}

export function Bar({ label, percent, colour }: { label: string; percent: number; colour: string }) {
  return (
    <div role="img" aria-label={label} className="mt-1.5 h-2 overflow-hidden rounded-full bg-muted">
      <div className={`h-full ${colour}`} style={{ width: `${Math.min(100, Math.max(0, percent))}%` }} />
    </div>
  );
}
