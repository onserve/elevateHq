import type { Metadata } from 'next';
import { GroupsView } from '@/components/finance/groups/groups-view';
import { requireFeature } from '@/lib/api/service/feature-service';

export const metadata: Metadata = {
  title: 'Groups and categories',
  description: 'How each of your groups works.',
};

export default async function GroupsPage() {
  await requireFeature('meaning');
  return <GroupsView />;
}
