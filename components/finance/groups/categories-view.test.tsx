import { configure, screen, waitFor, within } from '@testing-library/react';
import { http } from 'msw/http';
import { toast } from 'sonner';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Rule } from '@/lib/api/service/category-service';
import { apiUrl } from '@/test/api';
import { apiError, apiOk } from '@/test/msw/responses';
import { server } from '@/test/msw/server';
import { renderWithProviders } from '@/test/render';
import { testSession } from '@/test/session';
import { CategoriesView } from './categories-view';

vi.mock('sonner', () => ({ toast: { error: vi.fn() } }));
configure({ asyncUtilTimeout: 5000 });
vi.setConfig({ testTimeout: 20_000 });

const rule: Rule = {
  id: 'r1',
  description: 'Payment from M. Achieng',
  kind: 'GROUP_MONEY',
  partOf: { id: 'g1', name: 'The Olals group', type: 'GROUP' },
  origin: 'ANSWER',
  learntOn: '2026-12-17',
  importedLines: 0,
  linesToReview: 1,
};

function mock(rules: Rule[] = [rule]) {
  server.use(
    http.get(apiUrl('/categories'), () =>
      apiOk([
        { id: 'c1', name: 'Rent', kind: 'SPENDING', starter: true },
        { id: 'c2', name: 'Dividends', kind: 'INCOME', starter: true },
      ]),
    ),
    http.get(apiUrl('/finance'), () => apiOk({ content: [{ date: '2025-11-14' }], last: true })),
    http.get(apiUrl('/income-sources'), () =>
      apiOk([{ id: 's1', name: 'Design', type: 'GIG', income: 19500, costs: 1500, net: 18000 }]),
    ),
    http.get(apiUrl('/rules'), () => apiOk(rules)),
  );
}

/** Records the query of every delete. */
function deletes(response: () => Response = () => apiOk(null)) {
  const seen: string[] = [];
  server.use(
    http.delete(apiUrl('/rules/r1'), ({ request }): Response => {
      seen.push(new URL(request.url).search);
      return response();
    }),
  );
  return seen;
}

const show = () => renderWithProviders(<CategoriesView />, { session: testSession() });
const removeButton = () => screen.findByRole('button', { name: 'Remove the rule for Payment from M. Achieng' });

beforeEach(() => vi.mocked(toast.error).mockClear());

describe('CategoriesView', () => {
  it('lists categories, income, side gigs and rules', async () => {
    mock();
    show();

    const row = (await removeButton()).closest('tr')!;
    expect(row).toHaveTextContent('Group money · The Olals group');
    expect(row).toHaveTextContent('Your answer, 17 Dec');
    expect(await screen.findByText('Rent')).toBeInTheDocument();
    expect(await screen.findByText('Side gig: Design')).toBeInTheDocument();
    expect(screen.getByText('Dividends')).toBeInTheDocument();
    expect(screen.getByText('Income 19,500 · costs 1,500')).toBeInTheDocument();
  });

  it('adds a spending category and a business', async () => {
    mock([]);
    const sent: unknown[] = [];
    server.use(
      http.post(apiUrl('/categories'), async ({ request }) => (sent.push(await request.json()), apiOk({}))),
      http.post(apiUrl('/income-sources'), async ({ request }) => (sent.push(await request.json()), apiOk({}))),
    );
    const { user } = show();
    expect(await screen.findByText('No rules left. New answers and labels will add them back.')).toBeInTheDocument();

    const field = await screen.findByRole('textbox', { name: 'New category' });
    await user.type(field, ' School fees ');
    await user.click(screen.getByRole('button', { name: 'Add' }));
    await waitFor(() => expect(field).toHaveValue(''));

    await user.click(screen.getByRole('button', { name: 'Add a side gig or business' }));
    await user.type(screen.getByRole('textbox', { name: 'Name' }), 'Kiosk');
    await user.selectOptions(screen.getByRole('combobox', { name: 'Type' }), 'Business');
    const gigs = screen.getByRole('region', { name: 'Side gigs and businesses' });
    await user.click(within(gigs).getByRole('button', { name: 'Add' }));

    await waitFor(() =>
      expect(sent).toEqual([
        { name: 'School fees', kind: 'SPENDING' },
        { name: 'Kiosk', type: 'BUSINESS' },
      ]),
    );
  });

  it('says when the category is already there', async () => {
    mock();
    server.use(http.post(apiUrl('/categories'), () => apiOk({ id: 'c1', name: 'Rent', kind: 'SPENDING' })));
    const { user } = show();

    const field = await screen.findByRole('textbox', { name: 'New category' });
    await user.type(field, 'Rent');
    await user.click(screen.getByRole('button', { name: 'Add' }));

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('You already have this category'));
    expect(field).toHaveValue('Rent');
  });

  it('removes a rule with no imported lines at once', async () => {
    mock();
    const seen = deletes();
    const { user } = show();

    await user.click(await removeButton());

    await waitFor(() => expect(seen).toEqual(['']));
  });

  it.each([
    ['Remove and change them', '?importedLines=3'],
    ['Remove, leave them', ''],
  ])('asks about imported lines: %s', async (choice, query) => {
    mock([{ ...rule, importedLines: 3 }]);
    const seen = deletes();
    const { user } = show();

    await user.click(await removeButton());
    expect(screen.getByRole('alertdialog')).toHaveTextContent('3 imported lines');
    expect(seen).toEqual([]);
    await user.click(screen.getByRole('button', { name: choice }));

    await waitFor(() => expect(seen).toEqual([query]));
  });

  it('asks for the month shown and refreshes the figures after a confirmed removal', async () => {
    mock([{ ...rule, importedLines: 3 }]);
    deletes();
    const months: (string | null)[] = [];
    let income = 19500;
    server.use(
      http.get(apiUrl('/income-sources'), ({ request }) => {
        months.push(new URL(request.url).searchParams.get('month'));
        return apiOk([{ id: 's1', name: 'Design', type: 'GIG', income, costs: 0, net: income }]);
      }),
    );
    const { user } = show();
    expect(await screen.findByText('Income 19,500 · costs 0')).toBeInTheDocument();
    expect(screen.getByText('Where money you earn comes from. November totals shown.')).toBeInTheDocument();
    expect(months).toEqual(['2025-11']);

    income = 7000;
    await user.click(await removeButton());
    await user.click(screen.getByRole('button', { name: 'Remove and change them' }));

    expect(await screen.findByText('Income 7,000 · costs 0')).toBeInTheDocument();
  });

  it('removes without asking again when no imported line is left', async () => {
    mock([{ ...rule, importedLines: 3 }]);
    const seen: string[] = [];
    server.use(
      http.delete(apiUrl('/rules/r1'), ({ request }): Response => {
        seen.push(new URL(request.url).search);
        return seen.length === 1 ? apiError(409, 'The number changed.') : apiOk(null);
      }),
    );
    const { user } = show();

    await user.click(await removeButton());
    server.use(http.get(apiUrl('/rules'), () => apiOk([{ ...rule, importedLines: 0 }])));
    await user.click(screen.getByRole('button', { name: 'Remove and change them' }));

    await waitFor(() => expect(seen).toEqual(['?importedLines=3', '']));
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  });

  it('asks again when the number of imported lines changed', async () => {
    mock([{ ...rule, importedLines: 3 }]);
    deletes(() => apiError(409, 'The number changed.'));
    const { user } = show();

    await user.click(await removeButton());
    server.use(http.get(apiUrl('/rules'), () => apiOk([{ ...rule, importedLines: 4 }])));
    await user.click(screen.getByRole('button', { name: 'Remove and change them' }));

    await waitFor(() => expect(screen.getByRole('alertdialog')).toHaveTextContent('4 imported lines'));
  });

  it('says when a rule is not found', async () => {
    mock();
    deletes(() => apiError(404, 'Rule not found'));
    const { user } = show();

    await user.click(await removeButton());

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Rule not found'));
  });

  it('offers a retry when the rules cannot be loaded', async () => {
    mock();
    server.use(http.get(apiUrl('/rules'), () => apiError(403, 'No')));
    show();

    expect(await screen.findByText('Your rules could not be loaded.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });
});
