import { requireFeature } from '@/lib/api/service/feature-service';

/**
 * Tasks are parked behind the `tasks` feature flag: when it is off, /tasks is not-found.
 * Layouts and pages render in parallel, so the page also calls requireFeature before
 * fetching anything.
 */
export default async function TasksLayout({ children }: { children: React.ReactNode }) {
  await requireFeature('tasks');
  return children;
}
