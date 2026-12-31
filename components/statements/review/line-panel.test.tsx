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

const rent: StatementLine = {
  id: 'l1',
  date: '2026-11-01',
  description: 'Pay bill: Rent',
  direction: 'DEBIT',
  amount: 18000,
  kind: 'SPENDING',
  reason: 'Paid to your landlord',
  category: { id: 'c1', name: 'Rent', kind: 'SPENDING' },
};
const faint: StatementLine = {
  id: 'l2',
  date: '2026-11-26',
  description: 'Buy goods: Naivas',
  direction: 'DEBIT',
  amount: 1400,
  kind: 'SPENDING',
  check: { needed: true, asRead: 'NAIVAS 1,4?0.00', amountFromBalance: 1450 },
};
const unknown: StatementLine = {
  id: 'l3',
  date: '2026-11-29',
  description: 'Sent to J. Doe',
  direction: 'DEBIT',
  amount: 500,
  kind: 'NOT_SURE',
  question: {
    id: 'q1',
    type: 'NOT_SURE_PAYMENT',
    status: 'OPEN',
    prompt: 'What are your payments to J. Doe?',
    askedAt: '2026-12-02T08:00:00Z',
    lineId: 'l3',
    statementId: 's1',
  },
};

let sent: { path: string; body: unknown }[];
function mock({
  lines = [rent] as StatementLine[],
  review = {} as Partial<Review>,
  pages = [lines] as StatementLine[][],
  answer = () => apiOk({}) as Response,
} = {}) {
  sent = [];
  const all = pages.flat();
  const record = async ({ request }: { request: Request }) => {
    sent.push({ path: `${request.method} ${new URL(request.url).pathname.replace('/api/v1', '')}`, body: await request.json() });
    return answer();
  };
  server.use(
    http.get(apiUrl('/statements/s1'), () =>
      apiOk({
        statement: { id: 's1', filename: 'nov.pdf', status: 'COMPLETED' },
        account: { id: 'a1', type: 'FINTECH', displayName: 'M-Pesa ••7712', numberLast4: '7712' },
        toReview: { lines: all.length, byKind: [] },
        imported: { lines: 0, byKind: [] },
        ...review,
      }),
    ),
    http.post(apiUrl('/questions/q9/answer-member'), record),
    http.get(apiUrl('/statements/s1/lines'), ({ request }) => {
      const number = Number(new URL(request.url).searchParams.get('page'));
      return apiOk({
        content: pages[number],
        totalElements: all.length,
        totalPages: pages.length,
        number,
        size: 50,
        first: number === 0,
        last: number === pages.length - 1,
        empty: false,
      });
    }),
    http.get(apiUrl('/statements/s1/lines/:lineId'), ({ params }) => {
      const found = all.find((l) => l.id === params.lineId);
      return found ? apiOk(found) : new HttpResponse(null, { status: 404 });
    }),
    http.get(apiUrl('/categories'), () =>
      apiOk([
        { id: 'c1', name: 'Rent', kind: 'SPENDING' },
        { id: 'c2', name: 'Groceries', kind: 'SPENDING' },
        { id: 'c3', name: 'Salary', kind: 'INCOME' },
      ]),
    ),
    http.get(apiUrl('/part-of-options'), () => apiOk([{ id: 'g1', name: 'Odocks Chama', type: 'GROUP' }])),
    http.patch(apiUrl('/statements/s1/lines'), record),
    http.post(apiUrl('/statements/s1/lines/:lineId/check'), record),
    http.post(apiUrl('/questions/q1/:how'), record),
  );
}

const show = () => renderWithProviders(<StatementReview statementId="s1" />, { session: testSession() });
const panel = async (name: string) => {
  const aside = await screen.findByRole('complementary', { name: 'Selected transaction' });
  await within(aside).findByRole('heading', { name });
  return within(aside);
};

describe('Statement side panel', () => {
  beforeEach(() => {
    vi.spyOn(toast, 'error').mockClear();
  });

  it('shows the picked line with its kind, category and why', async () => {
    mock({ lines: [rent, faint] });
    const { user } = show();
    // The first line that needs the user is open.
    await panel('Buy goods: Naivas');
    await user.click(screen.getByRole('button', { name: 'Pay bill: Rent' }));
    const aside = await panel('Pay bill: Rent');
    expect(aside.getByText('−KES 18,000.00')).toBeInTheDocument();
    expect(aside.getByText('01 Nov · M-Pesa ••7712')).toBeInTheDocument();
    expect(aside.getByText('Paid to your landlord')).toBeInTheDocument();
    expect(aside.getByRole('button', { name: 'Spending' })).toHaveAttribute('aria-pressed', 'true');
    expect(aside.getByRole('combobox', { name: 'Category' })).toHaveValue('c1');
    expect(aside.queryByText('Check this line')).not.toBeInTheDocument();
  });

  it('changes the kind, category and part of one line', async () => {
    mock();
    const { user } = show();
    const aside = await panel('Pay bill: Rent');
    await user.click(aside.getByRole('button', { name: 'Saved' }));
    await waitFor(() => expect(sent).toHaveLength(1));
    await aside.findByRole('option', { name: 'Odocks Chama' });
    await waitFor(() => expect(aside.getByRole('combobox', { name: 'Part of' })).toBeEnabled());
    await user.selectOptions(aside.getByRole('combobox', { name: 'Part of' }), 'GROUP:g1');
    await waitFor(() => expect(sent).toHaveLength(2));
    await waitFor(() => expect(aside.getByRole('combobox', { name: 'Category' })).toBeEnabled());
    await user.selectOptions(aside.getByRole('combobox', { name: 'Category' }), '');
    await waitFor(() => expect(sent).toHaveLength(3));
    const selection = { lineIds: ['l1'] };
    expect(sent.map((s) => s.body)).toEqual([
      { selection, kind: 'SAVED' },
      { selection, partOf: { type: 'GROUP', id: 'g1' } },
      { selection, category: {} },
    ]);
    expect(sent[0].path).toBe('PATCH /statements/s1/lines');
  });

  it('says why a change was refused', async () => {
    mock({ answer: () => HttpResponse.json({ code: 404, message: 'Statement not found' }, { status: 404 }) });
    const { user } = show();
    const aside = await panel('Pay bill: Rent');
    await user.click(aside.getByRole('button', { name: 'Saved' }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Statement not found'));
  });

  it('does not let a fixed kind change', async () => {
    mock({ lines: [{ ...rent, kindFixed: true }] });
    show();
    const aside = await panel('Pay bill: Rent');
    expect(aside.getByRole('button', { name: 'Saved' })).toBeDisabled();
  });

  it('confirms a doubtful line', async () => {
    mock({ lines: [faint] });
    const { user } = show();
    const aside = await panel('Buy goods: Naivas');
    expect(aside.getByText('NAIVAS 1,4?0.00')).toBeInTheDocument();
    await user.click(aside.getByRole('button', { name: 'Yes, 1,400.00 is right' }));
    await waitFor(() => expect(sent).toEqual([{ path: 'POST /statements/s1/lines/l2/check', body: {} }]));
  });

  it('fixes the amount, refusing bad input', async () => {
    mock({ lines: [faint] });
    const { user } = show();
    const aside = await panel('Buy goods: Naivas');
    await user.click(aside.getByRole('button', { name: 'Fix it' }));
    const input = aside.getByRole('textbox', { name: 'Amount, KES' });
    expect(input).toHaveValue('1450');
    for (const bad of ['0', '-5', '1.234', 'abc', '1450,50', '1,45.00']) {
      await user.clear(input);
      await user.type(input, bad);
      await user.click(aside.getByRole('button', { name: 'Save' }));
      expect(aside.getByRole('alert')).toBeInTheDocument();
    }
    expect(sent).toEqual([]);
    await user.clear(input);
    await user.type(input, '1,450.50');
    await user.click(aside.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(sent.map((s) => s.body)).toEqual([{ amount: 1450.5 }]));
  });

  it('answers a question with the kind picked', async () => {
    mock({ lines: [unknown] });
    const { user } = show();
    const aside = await panel('Sent to J. Doe');
    expect(aside.getByText('What are your payments to J. Doe?')).toBeInTheDocument();
    await user.click(aside.getByRole('button', { name: 'Spending' }));
    await waitFor(() => expect(sent).toEqual([{ path: 'POST /questions/q1/answer', body: { kind: 'SPENDING' } }]));
  });

  it('answers about a dropped match, also with the kind the line already has', async () => {
    mock({ lines: [{ ...unknown, kind: 'SPENDING', question: { ...unknown.question!, type: 'MATCH_DROPPED' } }] });
    const { user } = show();
    const aside = await panel('Sent to J. Doe');
    await user.click(aside.getByRole('button', { name: 'Spending' }));

    await waitFor(() => expect(sent.map((s) => s.path)).toEqual(['POST /questions/q1/answer']));
  });

  it('undoes an answered question', async () => {
    mock({ lines: [{ ...unknown, kind: 'SPENDING', labelledBy: 'ANSWER', question: { ...unknown.question!, status: 'ANSWERED' } }] });
    const { user } = show();
    const aside = await panel('Sent to J. Doe');
    await user.click(aside.getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(sent.map((s) => s.path)).toEqual(['POST /questions/q1/undo']));
  });

  it('offers no undo once the line was changed by hand', async () => {
    mock({ lines: [{ ...unknown, kind: 'SPENDING', labelledBy: 'USER', question: { ...unknown.question!, status: 'ANSWERED' } }] });
    show();
    const aside = await panel('Sent to J. Doe');
    expect(aside.queryByRole('button', { name: 'Undo' })).not.toBeInTheDocument();
  });

  it('dismisses a question', async () => {
    const success = vi.spyOn(toast, 'success');
    mock({ lines: [unknown] });
    const { user } = show();
    const aside = await panel('Sent to J. Doe');
    await user.click(aside.getByRole('button', { name: 'Don’t ask me' }));
    await waitFor(() => expect(success).toHaveBeenCalledWith('You will not be asked about this payee.'));
    expect(sent.map((s) => s.path)).toEqual(['POST /questions/q1/dismiss']);
  });

  it('offers only the categories of the kind', async () => {
    mock();
    show();
    const aside = await panel('Pay bill: Rent');
    await aside.findByRole('option', { name: 'Groceries' });
    expect(aside.queryByRole('option', { name: 'Salary' })).not.toBeInTheDocument();
  });

  it.each([
    ['the kind has none', { ...rent, kind: 'SAVED' as const, category: undefined }, 'Saved has no categories. Only Income and Spending do.'],
    ['the kind is fixed', { ...rent, kindFixed: true }, 'A line of the loan itself is always Loan and has no category.'],
  ])('disables the category and says why when %s', async (_, line, hint) => {
    mock({ lines: [line] });
    show();
    const aside = await panel('Pay bill: Rent');
    const select = aside.getByRole('combobox', { name: 'Category' });
    await waitFor(() => expect(select).toBeDisabled());
    expect(select).toHaveAccessibleDescription(hint);
  });

  it.each([
    ['money out', 'DEBIT' as const, 'SPENDING', 'c2', 'Groceries', 'Salary'],
    ['money in', 'CREDIT' as const, 'INCOME', 'c3', 'Salary', 'Groceries'],
  ])('sets kind and category together on a Not sure line, %s', async (_, direction, kind, id, offered, hidden) => {
    mock({ lines: [{ ...unknown, direction, question: undefined }] });
    const { user } = show();
    const aside = await panel('Sent to J. Doe');
    await aside.findByRole('option', { name: offered });
    expect(aside.queryByRole('option', { name: hidden })).not.toBeInTheDocument();
    await user.selectOptions(aside.getByRole('combobox', { name: 'Category' }), id);
    await waitFor(() =>
      expect(sent).toEqual([
        { path: 'PATCH /statements/s1/lines', body: { selection: { lineIds: ['l3'] }, kind, category: { id } } },
      ]),
    );
  });

  it('answers an open question with the category picked', async () => {
    mock({ lines: [unknown] });
    const { user } = show();
    const aside = await panel('Sent to J. Doe');
    await aside.findByRole('option', { name: 'Groceries' });
    await user.selectOptions(aside.getByRole('combobox', { name: 'Category' }), 'c2');
    await waitFor(() =>
      expect(sent).toEqual([{ path: 'POST /questions/q1/answer', body: { kind: 'SPENDING', categoryId: 'c2' } }]),
    );
  });

  it('says why a category picked on a Not sure line was refused', async () => {
    mock({
      lines: [unknown],
      answer: () => HttpResponse.json({ code: 404, message: 'Category not found' }, { status: 404 }),
    });
    const { user } = show();
    const aside = await panel('Sent to J. Doe');
    await aside.findByRole('option', { name: 'Groceries' });
    await user.selectOptions(aside.getByRole('combobox', { name: 'Category' }), 'c2');
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Category not found'));
  });

  it('fixes a line that was already checked', async () => {
    mock({ lines: [{ ...faint, check: { needed: false, confirmedAt: '2026-12-02T08:00:00Z' } }] });
    const { user } = show();
    const aside = await panel('Buy goods: Naivas');
    await user.click(aside.getByRole('button', { name: 'Fix it' }));
    const input = aside.getByRole('textbox', { name: 'Amount, KES' });
    await user.clear(input);
    await user.type(input, '1450');
    await user.click(aside.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(aside.queryByRole('textbox')).not.toBeInTheDocument());
    expect(sent.map((s) => s.body)).toEqual([{ amount: 1450 }]);
  });

  describe('a rule that matches imported lines', () => {
    const learnt = () => apiOk({ changed: 1, rules: [{ id: 'r1', linesLabelled: 2, importedLines: 3 }] });

    async function change(apply: () => Response = () => apiOk({})) {
      const success = vi.spyOn(toast, 'success');
      mock({ answer: learnt });
      server.use(
        http.post(apiUrl('/rules/r1/apply'), async ({ request }) => {
          sent.push({ path: 'POST /rules/r1/apply', body: await request.json() });
          return apply();
        }),
      );
      const { user } = show();
      const aside = await panel('Pay bill: Rent');
      await user.click(aside.getByRole('button', { name: 'Saved' }));
      const dialog = await screen.findByRole('alertdialog', { name: 'Also change 3 imported transactions?' });
      expect(success).toHaveBeenCalledWith('2 other lines to review labelled too.');
      return { user, dialog: within(dialog), success };
    }

    it('changes them when the user agrees', async () => {
      const { user, dialog, success } = await change();
      await user.click(dialog.getByRole('button', { name: 'Change them' }));
      await waitFor(() => expect(success).toHaveBeenCalledWith('3 imported transactions changed.'));
      expect(sent[1]).toEqual({ path: 'POST /rules/r1/apply', body: { importedLines: 3 } });
    });

    it('leaves them when the user declines', async () => {
      const { user, dialog } = await change();
      await user.click(dialog.getByRole('button', { name: 'Keep them' }));
      await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
      expect(sent).toHaveLength(1);
    });

    it('says so when their number changed', async () => {
      const message = 'The number of imported lines changed';
      const { user, dialog } = await change(() => HttpResponse.json({ code: 409, message }, { status: 409 }));
      await user.click(dialog.getByRole('button', { name: 'Change them' }));
      await waitFor(() => expect(toast.error).toHaveBeenCalledWith(message));
    });
  });

  it('turns to the page of the line to check', async () => {
    mock({
      pages: [[rent], [faint]],
      review: { linesToCheck: 1, firstLineToCheck: { id: 'l2', state: 'TO_REVIEW' } },
    });
    const { user } = show();
    await panel('Pay bill: Rent');
    await user.click(screen.getByRole('button', { name: 'Check it' }));
    await panel('Buy goods: Naivas');
    expect(await screen.findByRole('button', { name: 'Buy goods: Naivas' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('says so when the line to check is gone', async () => {
    mock({ review: { linesToCheck: 1, firstLineToCheck: { id: 'gone', state: 'TO_REVIEW' } } });
    const { user } = show();
    await user.click(await screen.findByRole('button', { name: 'Check it' }));
    expect(await screen.findByText('This transaction is no longer there.')).toBeInTheDocument();
  });
});

describe('a question about a group member', () => {
  const asked: StatementLine = {
    ...rent,
    question: {
      id: 'q9',
      type: 'GROUP_MEMBER',
      status: 'OPEN',
      prompt: 'Is M. Achieng in The Olals group?',
      askedAt: '2026-12-02T08:00:00Z',
      lineId: rent.id!,
      statementId: 's1',
    },
  };

  it('sends the answer', async () => {
    mock({ lines: [asked] });
    renderWithProviders(<StatementReview statementId="s1" />, { session: testSession() });
    (await screen.findByRole('button', { name: 'No, it is mine' })).click();
    await waitFor(() => expect(sent).toContainEqual({ path: 'POST /questions/q9/answer-member', body: { member: false } }));
  });

  it('asks about the imported lines the answer’s rule matches', async () => {
    const success = vi.spyOn(toast, 'success');
    mock({ lines: [asked] });
    server.use(
      http.post(apiUrl('/questions/q9/answer-member'), () =>
        apiOk({ question: asked.question, rule: { id: 'r1', linesLabelled: 2, importedLines: 3 } }),
      ),
    );
    const { user } = renderWithProviders(<StatementReview statementId="s1" />, { session: testSession() });
    await user.click(await screen.findByRole('button', { name: 'Yes, a member' }));
    expect(await screen.findByRole('alertdialog', { name: 'Also change 3 imported transactions?' })).toBeInTheDocument();
    expect(success).toHaveBeenCalledWith('2 other lines to review labelled too.');
  });
});
