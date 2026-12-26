'use client';

import { cn } from '@/lib/utils';
import { useFeatures } from '@/components/providers/features-provider';
import { DashboardProjectsFeed } from './dashboard-projects-feed';
import { DashboardDocumentsFeed } from './dashboard-documents-feed';

/**
 * Two-panel content grid: Projects (left) and Documents (right).
 * Projects are parked behind the `projects` flag; when it is off the projects feed isn't
 * mounted (so it makes no request) and Documents takes the full width.
 */
export function DashboardFeeds() {
  const { projects } = useFeatures();

  return (
    <div className={cn('grid grid-cols-1 gap-6', projects && 'lg:grid-cols-2')}>
      {projects && <DashboardProjectsFeed />}
      <DashboardDocumentsFeed />
    </div>
  );
}
