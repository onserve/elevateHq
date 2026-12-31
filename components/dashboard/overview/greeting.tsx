'use client';

import { getTimeGreeting } from '@/components/dashboard/dashboard-utils';

/** Greets by the time of day where the user is, so the server's guess may be replaced. */
export function Greeting({ name }: { name: string }) {
  return (
    <h1 suppressHydrationWarning className="text-3xl font-bold tracking-tight">
      {getTimeGreeting()}, {name.split(' ')[0]}
    </h1>
  );
}
