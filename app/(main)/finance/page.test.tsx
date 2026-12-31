import { isValidElement, type ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { FinanceGroups } from '@/components/finance/groups/finance-groups';
import { FinanceOverview } from '@/components/finance/overview/finance-overview';
import { getFeatures } from '@/lib/api/service/feature-service';
import FinancePage from './page';

vi.mock('@/lib/api/service/feature-service', () => ({ getFeatures: vi.fn() }));
vi.mock('@/lib/api/service/finance-service', () => ({ getTransactions: vi.fn() }));

const has = (node: ReactNode, type: unknown = FinanceGroups): boolean =>
  Array.isArray(node)
    ? node.some((child) => has(child, type))
    : isValidElement<{ children?: ReactNode }>(node) && (node.type === type || has(node.props.children, type));

describe('/finance', () => {
  it.each([true, false])('shows the groups only with the meaning flag (%s)', async (meaning) => {
    vi.mocked(getFeatures).mockResolvedValue({ projects: false, tasks: false, meaning });
    expect(has(await FinancePage({ searchParams: Promise.resolve({}) }))).toBe(meaning);
  });

  it.each([true, false])('shows the new top half only with the overview flag (%s)', async (overview) => {
    vi.mocked(getFeatures).mockResolvedValue({ projects: false, tasks: false, overview });
    expect(has(await FinancePage({ searchParams: Promise.resolve({}) }), FinanceOverview)).toBe(overview);
  });
});
