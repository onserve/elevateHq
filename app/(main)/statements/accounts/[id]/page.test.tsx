import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AccountView } from '@/components/statements/account/account-view';
import { getAccount } from '@/lib/api/service/account-service';
import { requireFeature } from '@/lib/api/service/feature-service';
import AccountDetailPage from './page';

vi.mock('@/lib/api/service/feature-service', () => ({ requireFeature: vi.fn() }));
vi.mock('@/lib/api/service/account-service', () => ({ getAccount: vi.fn() }));
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NOT_FOUND');
  },
}));

const render = () => AccountDetailPage({ params: Promise.resolve({ id: 'a1' }) });

describe('/statements/accounts/[id]', () => {
  beforeEach(() => {
    vi.mocked(requireFeature).mockReset();
    vi.mocked(getAccount).mockReset().mockResolvedValue({});
  });

  it('shows the account', async () => {
    const page = await render();

    expect(requireFeature).toHaveBeenCalledWith('meaning');
    expect(page.type).toBe(AccountView);
    expect(page.props).toEqual({ accountId: 'a1' });
  });

  it('is not found with the flag off, without asking for the account', async () => {
    vi.mocked(requireFeature).mockRejectedValue(new Error('NOT_FOUND'));

    await expect(render()).rejects.toThrow('NOT_FOUND');
    expect(getAccount).not.toHaveBeenCalled();
  });

  it('is not found for an account that is not this user’s', async () => {
    vi.mocked(getAccount).mockResolvedValue(null);

    await expect(render()).rejects.toThrow('NOT_FOUND');
  });
});
