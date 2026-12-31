import { isValidElement, type ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { FinanceGroups } from '@/components/finance/groups/finance-groups';
import { getFeatures } from '@/lib/api/service/feature-service';
import FinancePage from './page';

vi.mock('@/lib/api/service/feature-service', () => ({ getFeatures: vi.fn() }));
vi.mock('@/lib/api/service/finance-service', () => ({ getTransactions: vi.fn() }));

const has = (node: ReactNode): boolean =>
  Array.isArray(node)
    ? node.some(has)
    : isValidElement<{ children?: ReactNode }>(node) && (node.type === FinanceGroups || has(node.props.children));

describe('/finance', () => {
  it.each([true, false])('shows the groups only with the meaning flag (%s)', async (meaning) => {
    vi.mocked(getFeatures).mockResolvedValue({ projects: false, tasks: false, meaning });
    expect(has(await FinancePage({ searchParams: Promise.resolve({}) }))).toBe(meaning);
  });
});
