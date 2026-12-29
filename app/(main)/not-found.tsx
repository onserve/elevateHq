import Link from 'next/link';
import { PageHeader } from '@/components/shared/page-header';
import { Button } from '@/components/ui/button';

/** Rendered inside the app shell for unknown URLs and notFound() calls. */
export default function NotFound() {
  return (
    <div className="p-4 lg:p-8">
      <PageHeader
        title="Page not found"
        subtitle="There is nothing at this address. It may have moved or been deleted."
        actions={
          <Button asChild>
            <Link href="/dashboard">Back to Dashboard</Link>
          </Button>
        }
      />
    </div>
  );
}
