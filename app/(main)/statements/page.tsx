import { Metadata } from 'next';
import { StatementsView } from '@/components/statements/statements-view';

export const metadata: Metadata = {
  title: 'Statements',
  description: 'Every statement, filed under its account',
};

export default function StatementsPage() {
  return <StatementsView />;
}
