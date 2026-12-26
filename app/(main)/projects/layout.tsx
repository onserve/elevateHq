import { requireFeature } from '@/lib/api/service/feature-service';

/**
 * Projects are parked behind the `projects` feature flag.
 *
 * When it is off, every /projects route is not-found. The check is here, in the layout,
 * so /projects/[id] shows the app's not-found page rather than its own "Project Not Found"
 * (which links back to /projects). Layouts and pages render in parallel, so each page
 * also calls requireFeature before fetching anything.
 */
export default async function ProjectsLayout({ children }: { children: React.ReactNode }) {
  await requireFeature('projects');
  return children;
}
