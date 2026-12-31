import { screen, within } from '@testing-library/react';
import { http } from 'msw/http';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Statement } from '@/lib/api/service/account-service';
import type { PathParams, ResponseBody } from '@/lib/api/types';
import { FeaturesProvider } from '@/components/providers/features-provider';
import { apiUrl } from '@/test/api';
import { apiError, apiOk, type MockBody } from '@/test/msw/responses';
import { server } from '@/test/msw/server';
import { renderWithProviders } from '@/test/render';
import { testSession } from '@/test/session';
import { StatementsView } from './statements-view';

type Accounts = NonNullable<ResponseBody<'getAccounts'>['data']>;
type Documents = NonNullable<ResponseBody<'getAllDocuments'>['data']>;

const statement = (extra: Partial<Statement>): Statement => ({
  id: 's-nov',
  filename: 'nov.pdf',
  status: 'COMPLETED',
  sourceChannel: 'GMAIL',
  periodStart: '2026-11-01',
  periodEnd: '2026-11-30',
  extractedTransactions: 18,
  readingCheckStatus: 'PASSED',
  uploadedDate: new Date().toISOString(),
  ...extra,
});

function mock(accounts: Accounts, documents: Documents['content'] = []) {
  server.use(
    http.get<PathParams<'getAccounts'>, never, MockBody<'getAccounts'>>(apiUrl('/accounts'), () => apiOk(accounts)),
    http.get<PathParams<'getAllDocuments'>, never, MockBody<'getAllDocuments'>>(
      apiUrl('/documents'),
      ({ request }) => {
        expect(new URL(request.url).searchParams.get('documentClass')).toBe('OTHER');
        return apiOk<Documents>({
          content: documents,
          totalElements: documents?.length,
          totalPages: 1,
          number: 0,
          size: 10,
          first: true,
          last: true,
          empty: !documents?.length,
        });
      },
    ),
  );
}

const show = (meaning = false) =>
  renderWithProviders(
    <FeaturesProvider features={{ projects: false, tasks: false, meaning }}>
      <StatementsView />
    </FeaturesProvider>,
    { session: testSession() },
  );

describe('StatementsView', () => {
  it('offers to open an account only with the meaning flag on', async () => {
    server.use(http.get(apiUrl('/google/status'), () => apiOk({ status: 'CONNECTED' })));
    mock({ groups: [{ type: 'BANK', accounts: [{ id: 'b', displayName: 'Salary', statements: [statement({})] }] }] });
    const off = show();
    await screen.findByRole('heading', { name: 'Salary' });
    expect(screen.queryByRole('link', { name: 'Open account Salary' })).not.toBeInTheDocument();
    off.unmount();

    show(true);
    expect(await screen.findByRole('link', { name: 'Open account Salary' })).toHaveAttribute(
      'href',
      '/statements/accounts/b',
    );
  });

  beforeEach(() => {
    server.use(
      http.get(apiUrl('/google/status'), () => apiOk({ status: 'CONNECTED' })),
    );
  });

  it('groups accounts by type and links a month to its statement', async () => {
    mock({
      groups: [
        {
          type: 'BANK',
          accounts: [{ id: 'b', displayName: 'Salary ••4821', statements: [statement({ id: 'bank-nov' })] }],
        },
        {
          type: 'FINTECH',
          accounts: [
            {
              id: 'a',
              displayName: 'Sare ••3390',
              latestClosingBalance: 6955,
              latestClosingDate: '2026-11-30',
              statements: [
                statement({ id: 'nov' }),
                statement({ id: 'oct', periodStart: '2026-10-01', periodEnd: '2026-10-31', extractedTransactions: 15 }),
              ],
            },
          ],
        },
      ],
    });
    show();

    const fintech = await screen.findByRole('region', { name: 'Fintech' });
    expect(within(fintech).getByText('KES 6,955')).toBeInTheDocument();
    expect(within(fintech).getByText('on 30 Nov')).toBeInTheDocument();
    const months = within(fintech).getAllByRole('link');
    expect(months.map((link) => link.getAttribute('href'))).toEqual(['/statements/oct', '/statements/nov']);
    const headings = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent);
    expect(headings).toEqual(['Fintech1 account', 'Banks1 account']);
    expect(await screen.findByRole('link', { name: 'Gmail connected' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Upload a statement' })).toHaveAttribute('href', '/statements/upload');
    expect(screen.queryByRole('region', { name: 'Just uploaded' })).not.toBeInTheDocument();
  });

  it('shows reading, failed and needs-check states, and a new account under Just uploaded', async () => {
    mock({
      groups: [
        {
          type: 'FINTECH',
          accounts: [
            {
              id: 'c',
              displayName: 'Cashia ••2210',
              createdFromDocumentId: 'new',
              statements: [
                statement({ id: 'new', filename: 'cashia.pdf', sourceChannel: 'UPLOAD' }),
                statement({
                  id: 'bad',
                  periodStart: '2026-10-01',
                  periodEnd: '2026-10-31',
                  readingCheckStatus: 'NEEDS_CHECK',
                  readingCheck: [{ check: 'balance', ok: false, detail: 'Off by KES 20' }],
                }),
                statement({ id: 'failed', status: 'FAILED', periodStart: '2026-09-01', periodEnd: '2026-09-30' }),
              ],
            },
          ],
        },
      ],
      statementsWithoutAccount: [
        statement({ id: 'r', filename: 'sare.pdf', status: 'PROCESSING', pagesRead: 4, pagesTotal: 4 }),
      ],
    });
    show();

    const just = await screen.findByRole('region', { name: 'Just uploaded' });
    expect(within(just).getByText(/Reading page 4 of 4\. It goes under its account/)).toBeInTheDocument();
    expect(within(just).getByText('Cashia ••2210')).toBeInTheDocument();
    expect(screen.getByText('NEW')).toBeInTheDocument();
    expect(screen.getByText('Needs check')).toBeInTheDocument();
    expect(screen.getByText(/Oct.*Off by KES 20/)).toBeInTheDocument();
    expect(screen.getByText('couldn’t be read')).toBeInTheDocument();
  });

  it('explains a locked file and keeps unfiled statements reachable', async () => {
    mock({
      groups: [],
      statementsWithoutAccount: [
        statement({ id: 'l', filename: 'locked.pdf', status: 'NEEDS_PASSWORD' }),
        statement({ id: 'old', filename: 'old.pdf' }),
        statement({ id: 'f', filename: 'broken.pdf', status: 'FAILED' }),
      ],
    });
    show();

    expect(await screen.findByText('locked.pdf is locked.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Set up this sender' })).toHaveAttribute('href', '/settings/email');
    expect(screen.getByRole('link', { name: 'old.pdf' })).toHaveAttribute('href', '/statements/old');
    expect(screen.queryByRole('link', { name: 'broken.pdf' })).not.toBeInTheDocument();
    expect(screen.getByText('Couldn’t be read')).toBeInTheDocument();
  });

  it('lists Other documents', async () => {
    mock({ groups: [] }, [
      {
        id: 'o',
        filename: 'Hospital bill',
        otherKind: 'Hospital statement',
        sourceChannel: 'UPLOAD',
        status: 'COMPLETED',
        embeddingStatus: 'COMPLETED',
        uploadedDate: '2026-11-14T09:00:00',
      },
    ]);
    show();

    const row = await screen.findByRole('row', { name: /Hospital bill/ });
    expect(row).toHaveTextContent('Hospital statement');
    expect(row).toHaveTextContent('Uploaded · 14 Nov');
    expect(row).toHaveTextContent('Read for the assistant');
    expect(screen.getByText('No statements yet')).toBeInTheDocument();
  });

  it('says when the lists cannot be loaded', async () => {
    server.use(
      http.get(apiUrl('/accounts'), () => apiError(500, 'boom')),
      http.get(apiUrl('/documents'), () => apiError(500, 'boom')),
    );
    show();

    expect(await screen.findByText('Your statements could not be loaded.', {}, { timeout: 15_000 })).toBeInTheDocument();
    expect(await screen.findByText('Your other documents could not be loaded.', {}, { timeout: 15_000 })).toBeInTheDocument();
  }, 40_000);
});
