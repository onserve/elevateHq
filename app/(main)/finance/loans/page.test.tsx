import { describe, expect, it, vi } from 'vitest';
import { LoansView } from '@/components/finance/loans/loans-view';
import { requireFeature } from '@/lib/api/service/feature-service';
import LoansPage from './page';

vi.mock('@/lib/api/service/feature-service', () => ({ requireFeature: vi.fn() }));

describe('/finance/loans', () => {
  it('shows the loans behind the meaning flag', async () => {
    const page = await LoansPage();

    expect(requireFeature).toHaveBeenCalledWith('meaning');
    expect(page.type).toBe(LoansView);
  });

  it('is not found with the flag off', async () => {
    vi.mocked(requireFeature).mockRejectedValueOnce(new Error('NOT_FOUND'));

    await expect(LoansPage()).rejects.toThrow('NOT_FOUND');
  });
});
