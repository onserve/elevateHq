import { configure, screen, waitFor, within } from '@testing-library/react';
import { HttpResponse } from 'msw';
import { http } from 'msw/http';
import { toast } from 'sonner';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Group } from '@/lib/api/service/group-service';
import { apiUrl } from '@/test/api';
import { apiError, apiOk } from '@/test/msw/responses';
import { server } from '@/test/msw/server';
import { renderWithProviders } from '@/test/render';
import { testSession } from '@/test/session';
import { turnDate } from './group-model';
import { GroupsView } from './groups-view';

vi.mock('sonner', () => ({ toast: { error: vi.fn() } }));
configure({ asyncUtilTimeout: 5000 });
vi.setConfig({ testTimeout: 20_000 });

const chama: Group = {
  id: 'g1',
  name: 'Odocks Chama',
  role: 'MEMBER',
  paidTo: 'GROUP_PAYBILL',
  paidToRef: '522533 ODOCKS',
  contributions: [
    { amount: 2500, members: 13, frequency: 'MONTHLY', style: 'ROTATING', startDate: '2026-12-01', myTurn: 13, fromTheOthers: 30000 },
  ],
  lends: false,
  hasDividends: false,
  members: [],
  importedLines: 0,
  importedLinesToChange: 0,
};

function mock(groups: Group[]) {
  server.use(
    http.get(apiUrl('/groups'), () => apiOk(groups)),
    http.get(apiUrl('/accounts'), () =>
      apiOk({ groups: [{ type: 'BANK', accounts: [{ id: 'acc', displayName: 'Salary account' }] }] }),
    ),
  );
}

const show = () => renderWithProviders(<GroupsView />, { session: testSession() });
const card = () => screen.getByRole('article', { name: 'Group card' });
const name = () => screen.findByRole('textbox', { name: 'Name' });

beforeEach(() => vi.mocked(toast.error).mockClear());

describe('GroupsView', () => {
  it('shows a saved group and its card, which follows the form', async () => {
    mock([chama]);
    const { user } = show();

    expect(await name()).toHaveValue('Odocks Chama');
    expect(screen.getByRole('textbox', { name: 'Pay bill and account (optional)' })).toHaveValue('522533 ODOCKS');
    expect(card()).toHaveTextContent('2,500 each month · 13 members');
    expect(card()).toHaveTextContent('Your turn: December 2027 · you receive 30,000');
    expect(card()).toHaveTextContent('Paid to the group’s paybill');
    expect(screen.getByRole('button', { name: 'Save group' })).toBeDisabled();

    await user.click(screen.getByRole('button', { name: 'The treasurer: members pay me' }));
    expect(card()).toHaveTextContent('You’re the treasurer');
    expect(card()).toHaveTextContent('Members’ payments to you');
    expect(screen.queryByRole('textbox', { name: /Pay bill/ })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Undo my changes' }));
    expect(card()).toHaveTextContent('You’re a member');
  });

  it('says what is missing before sending a new group', async () => {
    mock([]);
    const { user } = show();
    await name();

    await user.click(screen.getByRole('button', { name: 'Save group' }));

    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent('Give the group a name.');
    expect(alert).toHaveTextContent('members must be a number from 2 to 500');
    expect(alert).toHaveTextContent('your number in the order');
  });

  it('saves a new group and changes imported lines only once confirmed', async () => {
    const sent: unknown[] = [];
    mock([]);
    server.use(
      http.post(apiUrl('/groups'), async ({ request }) => {
        sent.push(await request.json());
        return apiOk({ group: chama, importedLines: 4, linesLabelled: 0 });
      }),
      http.post(apiUrl('/groups/g1/apply'), async ({ request }) => {
        sent.push(await request.json());
        return apiOk({ group: chama, importedLines: 0, linesLabelled: 4 });
      }),
    );
    const { user } = show();

    await user.type(await name(), 'Odocks Chama');
    await user.selectOptions(screen.getByRole('combobox', { name: 'Members pay into' }), 'GROUP_PAYBILL');
    await user.type(screen.getByRole('textbox', { name: /Pay bill/ }), '522533 ODOCKS');
    await user.selectOptions(screen.getByRole('combobox', { name: 'The money is kept in' }), 'acc');
    await user.type(screen.getByRole('textbox', { name: 'Amount each (KES)' }), '2,500');
    await user.type(screen.getByRole('textbox', { name: 'Members' }), '13');
    await user.type(screen.getByLabelText('Started'), '2026-12-01');
    await user.type(screen.getByRole('textbox', { name: 'Your number in the order' }), '2');
    await user.click(screen.getByRole('button', { name: 'Save group' }));

    const dialog = await screen.findByRole('alertdialog');
    expect(dialog).toHaveTextContent('4 imported lines');
    expect(sent).toEqual([
      expect.objectContaining({
        name: 'Odocks Chama',
        paidToRef: '522533 ODOCKS',
        keptInAccountId: 'acc',
        contributions: [
          { amount: 2500, members: 13, startDate: '2026-12-01', frequency: 'MONTHLY', style: 'ROTATING', myTurn: 2 },
        ],
      }),
    ]);

    await user.click(within(dialog).getByRole('button', { name: 'Change them' }));
    await waitFor(() => expect(sent[1]).toEqual({ importedLines: 4 }));
  });

  it.each([
    [404, 'Group not found'],
    [400, 'The name is too long'],
  ])('keeps the changes and says why a save was refused (%i)', async (status, message) => {
    mock([chama]);
    server.use(http.put(apiUrl('/groups/g1'), () => apiError(status, message)));
    const { user } = show();

    await user.type(await name(), ' 2');
    await user.click(screen.getByRole('button', { name: 'Save group' }));

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith(message));
    expect(screen.getByRole('textbox', { name: 'Name' })).toHaveValue('Odocks Chama 2');
  });

  it('keeps the first unsaved form when another group is added', async () => {
    mock([]);
    const { user } = show();

    await user.type(await name(), 'Olals');
    await user.click(screen.getByRole('button', { name: 'Add a group' }));
    expect(screen.getByRole('textbox', { name: 'Name' })).toHaveValue('');
    await user.click(screen.getByRole('button', { name: 'Olals' }));

    expect(screen.getByRole('textbox', { name: 'Name' })).toHaveValue('Olals');
  });

  it('says which fields the backend refused', async () => {
    mock([chama]);
    server.use(
      http.put(apiUrl('/groups/g1'), () =>
        HttpResponse.json(
          {
            timestamp: '2026-12-31T00:00:00Z',
            status: 400,
            error: 'Bad Request',
            message: 'Request validation failed',
            path: '/api/v1/groups/g1',
            fieldErrors: [{ field: 'paidToRef', message: 'size must be between 0 and 100' }],
          },
          { status: 400 },
        ),
      ),
    );
    const { user } = show();

    await user.type(await name(), ' 2');
    await user.click(screen.getByRole('button', { name: 'Save group' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('paidToRef: size must be between 0 and 100');
  });

  it('offers a waiting change again, and asks anew when the number has moved', async () => {
    const sent: unknown[] = [];
    let count = 4;
    mock([]);
    server.use(
      http.get(apiUrl('/groups'), () => apiOk([{ ...chama, importedLinesToChange: count }])),
      http.post(apiUrl('/groups/g1/apply'), async ({ request }) => {
        sent.push(await request.json());
        if (sent.length === 1) {
          count = 6;
          // `never`: a refusal doesn't decide the handler's inferred body type.
          return apiError(409, 'The number of lines has changed') as never;
        }
        count = 0;
        return apiOk({ group: chama, importedLines: 0, linesLabelled: 6 });
      }),
    );
    const { user } = show();
    await name();

    await user.click(screen.getByRole('button', { name: 'Change them…' }));
    await user.click(screen.getByRole('button', { name: 'Change them' }));
    await waitFor(() => expect(screen.getByRole('alertdialog')).toHaveTextContent('6 imported lines'));
    await user.click(screen.getByRole('button', { name: 'Change them' }));

    await waitFor(() => expect(screen.queryByRole('button', { name: 'Change them…' })).not.toBeInTheDocument());
    expect(sent).toEqual([{ importedLines: 4 }, { importedLines: 6 }]);
  });

  it('deletes after a warning, sending the number of imported lines', async () => {
    let asked = '';
    mock([{ ...chama, importedLines: 3 }]);
    server.use(
      http.delete(apiUrl('/groups/g1'), ({ request }) => {
        asked = new URL(request.url).search;
        return new Response(null, { status: 204 });
      }),
    );
    const { user } = show();
    await name();

    await user.click(screen.getByRole('button', { name: 'Delete group' }));
    const dialog = screen.getByRole('alertdialog');
    expect(dialog).toHaveTextContent('3 imported lines');
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    await waitFor(() => expect(asked).toBe('?importedLines=3'));
    expect(toast.error).not.toHaveBeenCalled();
  });

  it('offers to try again when the groups cannot be loaded', async () => {
    mock([]);
    server.use(http.get(apiUrl('/groups'), () => apiError(403, 'Not yours')));
    show();

    expect(await screen.findByRole('alert')).toHaveTextContent('Your groups could not be loaded.');
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });
});

describe('turnDate', () => {
  it('keeps to the last day of a shorter month, and steps weeks across years', () => {
    expect(turnDate('2027-01-31', 'MONTHLY', 1).toISOString().slice(0, 10)).toBe('2027-02-28');
    expect(turnDate('2026-11-30', 'QUARTERLY', 1).toISOString().slice(0, 10)).toBe('2027-02-28');
    expect(turnDate('2026-12-28', 'WEEKLY', 1).toISOString().slice(0, 10)).toBe('2027-01-04');
  });
});
