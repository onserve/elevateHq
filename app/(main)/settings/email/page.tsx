import type { Metadata } from 'next';
import { Suspense } from 'react';
import { EmailStatements } from '@/components/settings/email-statements';
import { Breadcrumb } from '@/components/shared/breadcrumb';
import { LoadingState } from '@/components/shared/loading-state';
import { PageHeader } from '@/components/shared/page-header';

export const metadata: Metadata = {
  title: 'Statements by email',
  description: 'Pick the senders whose statements are read from your Gmail.',
};

export default function EmailStatementsPage() {
  return (
    <div className="mx-auto min-h-full max-w-[1180px] space-y-6 p-4 md:p-8">
      <Breadcrumb
        items={[{ label: 'Settings', href: '/settings' }, { label: 'Statements by email' }]}
      />
      <PageHeader
        title="Statements by email"
        subtitle="Pick the senders whose statements we read for you. We check them every 6 hours, so new statements arrive on their own."
      />
      {/* EmailStatements reads the query string Google sends the user back with. */}
      <Suspense fallback={<LoadingState />}>
        <EmailStatements />
      </Suspense>
    </div>
  );
}
