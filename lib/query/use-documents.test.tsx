import { act, waitFor } from '@testing-library/react';
import { http } from 'msw/http';
import { toast } from 'sonner';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { apiUrl } from '@/test/api';
import { apiOk } from '@/test/msw/responses';
import { server } from '@/test/msw/server';
import { renderHookWithProviders } from '@/test/render';
import { testSession } from '@/test/session';
import { useSubmitTransactions } from './use-documents';

vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));

const line = (id: string) => ({
  extractedTransactionId: id,
  goalId: null,
  projectId: null,
  category: null,
});

async function importTwoLines(skipped: number) {
  server.use(
    http.post(apiUrl('/documents/transactions/select'), () =>
      apiOk({ message: 'Selection successful', skipped }),
    ),
  );
  const { result } = renderHookWithProviders(() => useSubmitTransactions('doc-1'), {
    session: testSession(),
  });
  act(() => result.current.mutate({ selectedTransactions: [line('a'), line('b')] }));
  await waitFor(() => expect(result.current.isSuccess).toBe(true));
}

describe('useSubmitTransactions', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('confirms an import with nothing skipped', async () => {
    const success = vi.spyOn(toast, 'success');

    await importTwoLines(0);

    expect(success).toHaveBeenCalledWith('Transactions imported successfully.');
  });

  it('says how many lines were skipped when the others were imported', async () => {
    const success = vi.spyOn(toast, 'success');

    await importTwoLines(1);

    expect(success).toHaveBeenCalledWith(
      'Transactions imported. 1 line was skipped: already imported from another statement.',
    );
  });

  it('does not claim an import when every line was skipped', async () => {
    const success = vi.spyOn(toast, 'success');
    const info = vi.spyOn(toast, 'info');

    await importTwoLines(2);

    expect(info).toHaveBeenCalledWith(
      'Nothing was imported. 2 lines were skipped: already imported from another statement.',
    );
    expect(success).not.toHaveBeenCalled();
  });
});
