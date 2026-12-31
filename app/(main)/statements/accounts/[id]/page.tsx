import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { AccountView } from '@/components/statements/account/account-view';
import { getAccount } from '@/lib/api/service/account-service';
import { requireFeature } from '@/lib/api/service/feature-service';

export const metadata: Metadata = {
  title: 'Account',
  description: 'One account and its statements.',
};

interface AccountDetailPageProps {
  params: Promise<{ id: string }>;
  /** `rename` opens the name form, to check a new account's name. */
  searchParams: Promise<{ rename?: string }>;
}

export default async function AccountDetailPage({ params, searchParams }: AccountDetailPageProps) {
  await requireFeature('meaning');
  const { id } = await params;
  if (!(await getAccount(id))) notFound();
  const { rename } = await searchParams;
  return <AccountView accountId={id} rename={rename === '1'} />;
}
