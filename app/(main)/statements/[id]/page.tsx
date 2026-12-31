import { Metadata } from 'next';
import { TransactionReviewClient } from '@/components/documents/transaction-review-client';
import { StatementReview } from '@/components/statements/review/statement-review';
import { getFeatures } from '@/lib/api/service/feature-service';
import { getStatementReview } from '@/lib/api/service/statement-service';

interface DocumentDetailPageProps {
  params: Promise<{ id: string }>;
}

export const metadata: Metadata = {
  title: 'Review & Categorize Transactions',
  description: 'Review extracted transactions and assign them to projects',
};

export default async function DocumentDetailPage({ params }: DocumentDetailPageProps) {
  const { id } = await params;
  const { meaning } = await getFeatures();
  // Other documents have no statement review: they keep the old page.
  if (meaning && (await getStatementReview(id))) return <StatementReview statementId={id} />;

  return (
    <div className="min-h-full p-8">
      <TransactionReviewClient documentId={id} />
    </div>
  );
}
