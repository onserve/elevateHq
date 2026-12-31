import { Metadata } from 'next';
import { StatementsView } from '@/components/statements/statements-view';

export const metadata: Metadata = {
  title: 'Statements',
  description: 'Every statement, filed under its account',
};

export default async function StatementsPage({
  searchParams,
}: {
  searchParams: Promise<{ compare?: string | string[] }>;
}) {
  // "?compare=id,id" ticks those accounts and opens the figures.
  const { compare } = await searchParams;
  const ids = typeof compare === 'string' ? compare.split(',').filter(Boolean) : [];
  return <StatementsView compare={ids} />;
}
