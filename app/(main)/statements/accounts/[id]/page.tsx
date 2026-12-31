import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { AccountView } from '@/components/statements/account/account-view';
import { getAccount } from '@/lib/api/service/account-service';
import { requireFeature } from '@/lib/api/service/feature-service';

export const metadata: Metadata = {
  title: 'Account',
  description: 'One account and its statements.',
};

export default async function AccountDetailPage({ params }: { params: Promise<{ id: string }> }) {
  await requireFeature('meaning');
  const { id } = await params;
  if (!(await getAccount(id))) notFound();
  return <AccountView accountId={id} />;
}
