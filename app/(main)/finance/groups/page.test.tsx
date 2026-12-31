import { describe, expect, it, vi } from 'vitest';
import { GroupsView } from '@/components/finance/groups/groups-view';
import { requireFeature } from '@/lib/api/service/feature-service';
import GroupsPage from './page';

vi.mock('@/lib/api/service/feature-service', () => ({ requireFeature: vi.fn() }));

describe('/finance/groups', () => {
  it('shows the groups behind the meaning flag', async () => {
    const page = await GroupsPage();

    expect(requireFeature).toHaveBeenCalledWith('meaning');
    expect(page.type).toBe(GroupsView);
  });

  it('is not found with the flag off', async () => {
    vi.mocked(requireFeature).mockRejectedValueOnce(new Error('NOT_FOUND'));

    await expect(GroupsPage()).rejects.toThrow('NOT_FOUND');
  });
});
