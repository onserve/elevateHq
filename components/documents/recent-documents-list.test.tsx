import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { RecentDocumentsList } from './recent-documents-list';

const content = vi.hoisted(() => [] as object[]);
vi.mock('@/lib/query/use-documents', () => ({
  useRecentDocuments: () => ({ data: { content, totalPages: 1 }, isLoading: false }),
}));

describe('RecentDocumentsList', () => {
  it('shows the 0 to 1 confidence score as a percentage', () => {
    const doc = {
      id: 'doc-1',
      filename: 'statement.pdf',
      source: 'BANK_STATEMENT',
      status: 'COMPLETED',
      uploadedDate: '2026-11-25T08:48:00Z',
      extractedTransactions: 3,
      selectedTransactions: 0,
      confidenceScore: 0.97,
    };

    content.push(doc);
    render(<RecentDocumentsList />);

    expect(screen.getByText('97% confidence')).toBeInTheDocument();
  });
});
