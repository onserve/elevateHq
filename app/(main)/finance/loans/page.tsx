import type { Metadata } from 'next';
import { LoansView } from '@/components/finance/loans/loans-view';
import { requireFeature } from '@/lib/api/service/feature-service';

export const metadata: Metadata = {
  title: 'Loans',
  description: 'What you borrowed, and what you still owe.',
};

export default async function LoansPage() {
  await requireFeature('meaning');
  return <LoansView />;
}
