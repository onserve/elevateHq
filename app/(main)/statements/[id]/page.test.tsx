import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TransactionReviewClient } from '@/components/documents/transaction-review-client';
import { StatementReview } from '@/components/statements/review/statement-review';
import { getFeatures } from '@/lib/api/service/feature-service';
import { getStatementReview } from '@/lib/api/service/statement-service';
import DocumentDetailPage from './page';

vi.mock('@/lib/api/service/feature-service', () => ({ getFeatures: vi.fn() }));
vi.mock('@/lib/api/service/statement-service', () => ({ getStatementReview: vi.fn() }));

const render = (line?: string) =>
  DocumentDetailPage({ params: Promise.resolve({ id: 's1' }), searchParams: Promise.resolve({ line }) });
const flag = (meaning: boolean) => vi.mocked(getFeatures).mockResolvedValue({ projects: false, tasks: false, meaning });

describe('/statements/[id]', () => {
  beforeEach(() => {
    vi.mocked(getStatementReview).mockReset().mockResolvedValue({});
  });

  it('shows the old page with the flag off, without asking for a review', async () => {
    flag(false);

    expect((await render()).props.children.type).toBe(TransactionReviewClient);
    expect(getStatementReview).not.toHaveBeenCalled();
  });

  it('shows the statement page with the flag on', async () => {
    flag(true);

    const page = await render();

    expect(page.type).toBe(StatementReview);
    expect(page.props).toEqual({ statementId: 's1' });
  });

  it('opens the line in the address', async () => {
    flag(true);

    expect((await render('l1')).props).toEqual({ statementId: 's1', lineId: 'l1' });
  });

  it('keeps the old page for a document that is not a statement', async () => {
    flag(true);
    vi.mocked(getStatementReview).mockResolvedValue(null);

    expect((await render()).props.children.type).toBe(TransactionReviewClient);
  });
});
