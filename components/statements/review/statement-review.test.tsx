import { configure, screen, waitFor, within } from '@testing-library/react';
import { HttpResponse } from 'msw';
import { http } from 'msw/http';
import { toast } from 'sonner';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { StatementLine, StatementReview as Review } from '@/lib/api/service/statement-service';
import { apiUrl } from '@/test/api';
import { apiOk } from '@/test/msw/responses';
import { server } from '@/test/msw/server';
import { renderWithProviders } from '@/test/render';
import { testSession } from '@/test/session';
import { StatementReview } from './statement-review';

configure({ asyncUtilTimeout: 5000 });
vi.setConfig({ testTimeout: 20_000 });

const review = (extra: Partial<Review> = {}): Review => ({
  statement: {
    id: 's1',
    filename: 'nov.pdf',
    status: 'COMPLETED',
    sourceChannel: 'GMAIL',
    uploadedDate: '2026-12-02T08:00:00Z',
    periodStart: '2026-11-01',
    periodEnd: '2026-11-30',
    openingBalance: 4150,
    closingBalance: 37000,
    extractedTransactions: 96,
    importedTransactions: 2,
    confidenceScore: 0.97,
    readingCheck: [
      { check: 'BALANCE', ok: true, detail: 'x' },
      { check: 'SUMMARY', ok: false, detail: 'The totals differ.' },
      { check: 'CONFIDENCE', ok: false, detail: 'Lines to check: 4.' },
    ],
  },
  account: { id: 'a1', type: 'FINTECH', displayName: 'M-Pesa ••7712', numberLast4: '7712' },
  totalIn: 8000,
  totalOut: 18000,
  moneyIn: [{ kind: 'LOAN', amount: 8000, lines: 1 }],
  moneyOut: [{ kind: 'SPENDING', amount: 18000, lines: 1 }],
  toReview: { lines: 120, byKind: [{ kind: 'SPENDING', lines: 90 }, { kind: 'LOAN', lines: 30 }] },
  imported: { lines: 2, byKind: [{ kind: 'SPENDING', lines: 2 }] },
  linesToCheck: 1,
  firstLineToCheck: { id: 'l2', state: 'TO_REVIEW' },
  ...extra,
});

const lines: StatementLine[] = [
  { id: 'l1', date: '2026-11-01', description: 'Pay bill: Rent', direction: 'DEBIT', amount: 18000, kind: 'SPENDING', category: { name: 'Rent' } },
  {
    id: 'l2',
    date: '2026-11-05',
    description: 'From loan app',
    direction: 'CREDIT',
    amount: 8000,
    kind: 'LOAN',
    check: { needed: true },
  },
];

let posted: { path: string; body: unknown }[];

function mock(data = review(), answer: () => Response = () => apiOk({ changed: 1 })) {
  posted = [];
  server.use(
    http.get(apiUrl('/statements/s1'), () => apiOk(data)),
    http.get(apiUrl('/statements/s1/lines'), ({ request }) => {
      const query = new URL(request.url).searchParams;
      const direction = query.get('direction');
      const content = query.get('state') === 'IMPORTED' ? [lines[0]] : lines.filter((l) => !direction || l.direction === direction);
      return apiOk({
        content,
        totalElements: direction ? 45 : content.length,
        totalPages: 1,
        number: 0,
        size: 50,
        first: true,
        last: true,
        empty: content.length === 0,
      });
    }),
    // The side panel (line-panel.test.tsx).
    http.get(apiUrl('/statements/s1/lines/:lineId'), ({ params }) => apiOk(lines.find((l) => l.id === params.lineId))),
    http.get(apiUrl('/categories'), () => apiOk([])),
    http.get(apiUrl('/part-of-options'), () => apiOk([])),
    http.post(apiUrl('/statements/s1/lines/*'), async ({ request }) => {
      posted.push({ path: new URL(request.url).pathname.split('/').pop()!, body: await request.json() });
      return answer();
    }),
  );
}

const show = () => renderWithProviders(<StatementReview statementId="s1" />, { session: testSession() });

describe('Statement page', () => {
  it.each([
    ['success', 1, 2, '1 transaction imported into Finance. 2 were skipped: already imported from another statement of this account.'],
    ['info', 0, 1, 'Nothing imported. 1 transaction was already imported from another statement of this account.'],
  ] as const)('says how many lines were skipped (%s)', async (kind, changed, skipped, message) => {
    const said = vi.spyOn(toast, kind);
    mock(review(), () => apiOk({ changed, skipped }));
    const { user } = show();

    await user.click(await screen.findByRole('checkbox', { name: 'Select Pay bill: Rent' }));
    await user.click(screen.getByRole('button', { name: 'Import Selected' }));

    await waitFor(() => expect(said).toHaveBeenCalledWith(message));
  });

  beforeEach(() => {
    vi.spyOn(toast, 'error').mockClear();
    vi.spyOn(toast, 'success').mockClear();
  });

  it('shows the header, reading check, bars and lines', async () => {
    mock();
    show();

    expect(await screen.findByRole('heading', { name: 'M-Pesa ••7712 · November 2026' })).toBeInTheDocument();
    expect(screen.getByText('96 lines read · 97% confidence')).toBeInTheDocument();
    expect(screen.getByText('2 imported')).toBeInTheDocument();
    expect(screen.getByText('Opening + in − out = closing')).toBeInTheDocument();
    expect(screen.getByText('The totals differ.')).toBeInTheDocument();
    expect(screen.queryByText('Lines to check: 4.')).not.toBeInTheDocument();
    expect(screen.getByText(/1 line read with low confidence/)).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Money in: KES 8,000' })).toBeInTheDocument();
    expect(await screen.findByText('−18,000.00')).toBeInTheDocument();
    expect(screen.getByText('+8,000.00')).toBeInTheDocument();
    expect(screen.getByText('Read with low confidence')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'To review (120)' })).toHaveAttribute('aria-pressed', 'true');

  });

  it('keeps the loaded statement when a refetch fails', async () => {
    mock();
    const { queryClient } = show();
    await screen.findByRole('heading', { name: 'M-Pesa ••7712 · November 2026' });
    server.use(http.get(apiUrl('/statements/s1'), () => HttpResponse.error()));

    await queryClient.refetchQueries({ queryKey: ['documents', 'statement', 's1'], exact: true });

    await waitFor(
      () => expect(queryClient.getQueryState(['documents', 'statement', 's1'])?.status).toBe('error'),
      { timeout: 15_000 },
    );
    expect(screen.getByRole('heading', { name: 'M-Pesa ••7712 · November 2026' })).toBeInTheDocument();
    expect(screen.queryByText('The statement could not be loaded.')).not.toBeInTheDocument();
  });

  it('imports the ticked lines by id', async () => {
    mock();
    const { user } = show();

    await user.click(await screen.findByRole('checkbox', { name: 'Select Pay bill: Rent' }));
    expect(screen.getByText('1 transaction selected')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Import Selected' }));

    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('1 transaction imported into Finance.'));
    expect(posted).toEqual([{ path: 'import', body: { selection: { lineIds: ['l1'] } } }]);
    await waitFor(() => expect(screen.queryByText('1 transaction selected')).not.toBeInTheDocument());
  });

  it('selects every line of the filter, beyond the page, with its count', async () => {
    mock();
    const { user } = show();

    await user.click(await screen.findByRole('button', { name: /^Spending 90/ }));
    await user.click(screen.getByRole('checkbox', { name: 'Select all' }));
    expect(screen.getByText('90 transactions selected')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Import Selected' }));

    await waitFor(() => expect(posted).toHaveLength(1));
    expect(posted[0].body).toEqual({ selection: { filter: { state: 'TO_REVIEW', kind: 'SPENDING', expectedCount: 90 } } });
  });

  it('selects credits with the count the backend gives', async () => {
    mock();
    const { user } = show();

    await user.click(await screen.findByRole('button', { name: 'Credits' }));
    expect(await screen.findByText('45 transactions selected')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Import Selected' }));

    await waitFor(() => expect(posted).toHaveLength(1));
    expect(posted[0].body).toEqual({ selection: { filter: { state: 'TO_REVIEW', direction: 'CREDIT', expectedCount: 45 } } });
  });

  it('keeps the other pages selected when one row is unticked after select all', async () => {
    mock();
    const ids = Array.from({ length: 120 }, (_, i) => `l${i + 1}`);
    server.use(
      http.get(apiUrl('/statements/s1/lines'), ({ request }) => {
        const query = new URL(request.url).searchParams;
        const size = Number(query.get('size'));
        const page = Number(query.get('page'));
        const content = ids.slice(page * size, (page + 1) * size).map((id) => ({ ...lines[0], id, description: id }));
        const totalPages = Math.ceil(ids.length / size);
        return apiOk({ content, totalElements: ids.length, totalPages, number: page, size, first: page === 0, last: page + 1 >= totalPages });
      }),
    );
    const { user } = show();

    await screen.findByRole('checkbox', { name: 'Select l1' });
    await user.click(screen.getByRole('checkbox', { name: 'Select all' }));
    await user.click(screen.getByRole('checkbox', { name: 'Select l1' }));
    expect(await screen.findByText('119 transactions selected')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Import Selected' }));

    await waitFor(() => expect(posted).toHaveLength(1));
    expect(posted[0].body).toEqual({ selection: { lineIds: ids.slice(1) } });
  });

  it('refreshes the dashboard after an import', async () => {
    mock();
    const { user, queryClient } = show();
    const invalidate = vi.spyOn(queryClient, 'invalidateQueries');

    await user.click(await screen.findByRole('checkbox', { name: 'Select Pay bill: Rent' }));
    await user.click(screen.getByRole('button', { name: 'Import Selected' }));

    await waitFor(() => expect(invalidate).toHaveBeenCalledWith({ queryKey: ['dashboard'] }));
  });

  it('moves imported lines back to review', async () => {
    mock();
    const { user } = show();

    await user.click(await screen.findByRole('button', { name: 'Imported (2)' }));
    await user.click(await screen.findByRole('checkbox', { name: 'Select Pay bill: Rent' }));
    await user.click(screen.getByRole('button', { name: 'Unselect & Delete' }));

    await waitFor(() => expect(posted[0]?.path).toBe('undo-import'));
  });

  it.each([
    [409, 'The lines changed since you selected them. Check the list and select again.'],
    [400, 'No lines to import.'],
  ])('says why an import was refused (%i)', async (status, message) => {
    mock(review(), () => HttpResponse.json({ status, message: 'No lines to import.' }, { status }));
    const { user } = show();

    await user.click(await screen.findByRole('checkbox', { name: 'Select Pay bill: Rent' }));
    await user.click(screen.getByRole('button', { name: 'Import Selected' }));

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith(message));
    expect(toast.success).not.toHaveBeenCalled();
  });

  it.each([404, 403])('says a statement that is missing or not yours was not found (%i)', async (status) => {
    server.use(http.get(apiUrl('/statements/s1'), () => HttpResponse.json({ status }, { status })));
    show();

    expect(await screen.findByRole('alert')).toHaveTextContent('This statement was not found.');
    expect(within(screen.getByRole('navigation')).getByRole('link', { name: 'Statements' })).toBeInTheDocument();
  });

  it('says why a file could not be read', async () => {
    mock(review({ statement: { id: 's1', filename: 'x.pdf', status: 'FAILED', failureReason: 'NO_TEXT' } }));
    show();

    expect(await screen.findByText('It couldn’t be read: no text could be read from it.')).toBeInTheDocument();
  });
});
