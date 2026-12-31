'use client';

import { Plus } from 'lucide-react';
import Link from 'next/link';
import { LoadingState } from '@/components/shared/loading-state';
import { Button } from '@/components/ui/button';
import { useGroupFigures, useGroups } from '@/lib/query/use-groups';
import { cn } from '@/lib/utils';
import { GroupCard } from './group-card';
import { toForm } from './group-model';

/** "Your groups" on Finance. */
export function FinanceGroups({ className }: { className?: string } = {}) {
  const groups = useGroups();
  const figures = useGroupFigures();
  const retry = () => {
    void groups.refetch();
    void figures.refetch();
  };

  return (
    <section aria-label="Your groups" className={cn('mb-10 flex flex-col gap-3', className)}>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold">Your groups</h2>
          <p className="text-[13px] text-muted-foreground">
            Each card is built from how you described the group. Chamas send no statements, so their payments are found on
            your M-Pesa and bank statements.
          </p>
        </div>
        <Button asChild variant="outline">
          <Link href="/finance/groups">
            <Plus aria-hidden="true" />
            Describe a group
          </Link>
        </Button>
      </div>
      {groups.isPending || figures.isPending ? (
        <LoadingState label="Loading your groups" />
      ) : !groups.data ? (
        <div className="flex items-center gap-3">
          <p role="alert" className="text-sm">Your groups could not be loaded.</p>
          <Button variant="outline" size="sm" onClick={retry}>Try again</Button>
        </div>
      ) : (
        <>
          {!figures.data && (
            <div className="flex items-center gap-3">
              <p role="alert" className="text-sm">The group figures could not be loaded.</p>
              <Button variant="outline" size="sm" onClick={retry}>Try again</Button>
            </div>
          )}
          <div className="grid items-start gap-4 lg:grid-cols-2">
            {groups.data.map((group) => (
              <GroupCard
                key={group.id}
                form={toForm(group)}
                keptIn={group.keptIn?.name}
                figures={figures.data?.groups?.find((f) => f.groupId === group.id)}
              />
            ))}
          </div>
        </>
      )}
    </section>
  );
}
