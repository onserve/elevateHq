import { fireEvent, screen, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw/http';
import { toast } from 'sonner';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { QueryProvider } from '@/components/providers/query-provider';
import { apiUrl } from '@/test/api';
import { apiOk } from '@/test/msw/responses';
import { server } from '@/test/msw/server';
import { renderWithProviders } from '@/test/render';
import { setTestSession, testSession } from '@/test/session';
import { UploadStatement } from './upload-statement';

const push = vi.fn();
vi.mock('next/navigation', async (importOriginal) => ({
  ...(await importOriginal<typeof import('next/navigation')>()),
  useRouter: () => ({ push }),
}));

const refuse = (code?: string, message = 'Refused') =>
  HttpResponse.json({ status: 400, message, code }, { status: 400 });

let sent: URLSearchParams[] = [];

/** Answers the uploads in order, keeping what each one sent. */
function answerUploads(...responses: Response[]) {
  server.use(
    http.post(apiUrl('/documents/upload'), async ({ request }) => {
      sent.push(new URLSearchParams(await request.text()));
      return responses.shift();
    }),
  );
}

function savedKeys(...labels: string[]) {
  server.use(
    http.get(apiUrl('/vault'), () =>
      apiOk({ content: labels.map((label, i) => ({ id: `key-${i + 1}`, label })) }),
    ),
  );
}

const pdf = () => new File(['%PDF'], 'statement.pdf', { type: 'application/pdf' });

async function submit(typeName = 'Bank', file = pdf()) {
  const { user } = renderWithProviders(<UploadStatement />);
  await user.upload(screen.getByLabelText('PDF file'), file);
  await screen.findByText(file.name);
  await user.click(screen.getByRole('button', { name: typeName }));
  await user.click(screen.getByRole('button', { name: 'Upload' }));
  return user;
}

const unlockButton = () => screen.getByRole('button', { name: 'Unlock and upload' });

describe('UploadStatement', () => {
  beforeEach(() => {
    setTestSession(testSession());
    push.mockReset();
    sent = [];
    savedKeys();
    // Node's fetch can't send jsdom's FormData (the request never leaves). The multipart
    // request itself is tested in document-service.test.ts, in the node environment.
    vi.stubGlobal('FormData', URLSearchParams);
  });

  it.each([
    ['Fintech', 'FINTECH'],
    ['Bank', 'BANK'],
    ['SACCO app', 'SACCO'],
    ['Loan app', 'LOAN'],
    ['Other document', 'OTHER'],
  ])('sends %s as the declared type, then goes to Statements', async (name, value) => {
    answerUploads(apiOk({ documentId: 'd1' }));

    await submit(name);

    await waitFor(() => expect(push).toHaveBeenCalledWith('/statements'));
    expect(sent[0].get('declaredType')).toBe(value);
    expect(sent[0].has('password')).toBe(false);
    expect(sent[0].has('savePassword')).toBe(false);
  });

  it('needs both a file and a type', async () => {
    const { user } = renderWithProviders(<UploadStatement />);
    expect(screen.getByRole('button', { name: 'Pick a type to continue' })).toBeDisabled();

    await user.click(screen.getByRole('button', { name: 'Bank' }));
    expect(screen.getByRole('button', { name: 'Upload' })).toBeDisabled();
  });

  it('refuses a file over 30MB and takes one of exactly 30MB', async () => {
    const { user } = renderWithProviders(<UploadStatement />);
    const sized = (bytes: number) => Object.defineProperty(pdf(), 'size', { value: bytes });

    await user.upload(screen.getByLabelText('PDF file'), sized(30 * 1024 * 1024 + 1));
    expect(await screen.findByRole('alert')).toHaveTextContent('over 30MB');
    expect(screen.queryByText('statement.pdf')).not.toBeInTheDocument();

    await user.upload(screen.getByLabelText('PDF file'), sized(30 * 1024 * 1024));
    expect(await screen.findByText('30.0 MB')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('refuses a file that is not a PDF', async () => {
    renderWithProviders(<UploadStatement />);

    fireEvent.change(screen.getByLabelText('PDF file'), {
      target: { files: [new File(['x'], 'photo.png', { type: 'image/png' })] },
    });

    expect(await screen.findByRole('alert')).toHaveTextContent('Choose a PDF file.');
  });

  it('takes a typed password, explains a wrong one, and saves it when ticked', async () => {
    answerUploads(refuse('PDF_PASSWORD_REQUIRED'), refuse('PDF_PASSWORD_INCORRECT'), apiOk({ documentId: 'd1' }));
    const user = await submit();

    expect(await screen.findByText('statement.pdf is locked.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Use a saved password' })).not.toBeInTheDocument();
    expect(unlockButton()).toBeDisabled();
    await user.type(screen.getByLabelText('Statement password'), 'guess');
    await user.click(unlockButton());
    expect(await screen.findByRole('alert')).toHaveTextContent('Incorrect password. Please try again.');
    expect(push).not.toHaveBeenCalled();
    await user.click(unlockButton());

    await waitFor(() => expect(push).toHaveBeenCalledWith('/statements'));
    expect(sent[2].get('password')).toBe('guess');
    expect(sent[2].get('savePassword')).toBe('true');
    expect(sent[2].get('declaredType')).toBe('BANK');
  });

  it('sends the name typed for a saved password, trimmed and limited to 200', async () => {
    answerUploads(refuse('PDF_PASSWORD_REQUIRED'), apiOk({ documentId: 'd1' }));
    const user = await submit();

    await user.type(await screen.findByLabelText('Statement password'), 'guess');
    const name = screen.getByLabelText('Name for this password (optional)');
    expect(name).toHaveAttribute('maxlength', '200');
    await user.type(name, '  Equity statements ');
    await user.click(unlockButton());

    await waitFor(() => expect(push).toHaveBeenCalled());
    expect(sent[1].get('passwordLabel')).toBe('Equity statements');
  });

  it('sends no name when the box is empty or the password is not saved', async () => {
    answerUploads(refuse('PDF_PASSWORD_REQUIRED'), refuse('PDF_PASSWORD_INCORRECT'), apiOk({ documentId: 'd1' }));
    const user = await submit();

    await user.type(await screen.findByLabelText('Statement password'), 'guess');
    await user.click(unlockButton());
    await screen.findByRole('alert');
    expect(sent[1].has('passwordLabel')).toBe(false);

    await user.type(screen.getByLabelText('Name for this password (optional)'), 'Equity');
    await user.click(screen.getByRole('checkbox', { name: /Save it to my vault/ }));
    expect(screen.queryByLabelText('Name for this password (optional)')).not.toBeInTheDocument();
    await user.click(unlockButton());

    await waitFor(() => expect(push).toHaveBeenCalled());
    expect(sent[2].has('passwordLabel')).toBe(false);
  });

  it('does not save the password when unticked', async () => {
    answerUploads(refuse('PDF_PASSWORD_REQUIRED'), apiOk({ documentId: 'd1' }));
    const user = await submit();

    await user.type(await screen.findByLabelText('Statement password'), 'guess');
    await user.click(screen.getByRole('checkbox', { name: /Save it to my vault/ }));
    await user.click(unlockButton());

    await waitFor(() => expect(push).toHaveBeenCalled());
    expect(sent[1].get('savePassword')).toBe('false');
  });

  it('unlocks with a saved password', async () => {
    savedKeys('M-Pesa', 'Bank statements');
    answerUploads(refuse('PDF_PASSWORD_REQUIRED'), refuse('PDF_PASSWORD_INCORRECT'), apiOk({ documentId: 'd1' }));
    const user = await submit();

    await user.click(await screen.findByRole('radio', { name: /Bank statements/ }));
    await user.click(unlockButton());
    expect(await screen.findByRole('alert')).toHaveTextContent("That saved password didn't open this file.");
    await user.click(screen.getByRole('radio', { name: /M-Pesa/ }));
    await user.click(unlockButton());

    await waitFor(() => expect(push).toHaveBeenCalled());
    expect(sent[1].get('vaultProfileId')).toBe('key-2');
    expect(sent[2].get('vaultProfileId')).toBe('key-1');
    expect(sent[2].has('password')).toBe(false);
    expect(sent[2].has('savePassword')).toBe(false);
  });

  it('still asks for the password when the backend sends no code', async () => {
    answerUploads(refuse(undefined, 'Invalid credentials. Try again'));

    await submit();

    expect(await screen.findByText('statement.pdf is locked.')).toBeInTheDocument();
  });

  it("says the file can't be read", async () => {
    answerUploads(refuse('PDF_UNREADABLE'));

    await submit();

    expect(await screen.findByRole('alert')).toHaveTextContent("This file can't be read.");
    expect(screen.queryByText('statement.pdf')).not.toBeInTheDocument();
    expect(push).not.toHaveBeenCalled();
  });

  it('leaves the password step when the unlocked file turns out unreadable', async () => {
    answerUploads(refuse('PDF_PASSWORD_REQUIRED'), refuse('PDF_UNREADABLE'));
    const user = await submit();

    await user.type(await screen.findByLabelText('Statement password'), 'guess');
    await user.click(unlockButton());

    expect(await screen.findByRole('alert')).toHaveTextContent("This file can't be read.");
    expect(screen.getByText('Choose a file')).toBeInTheDocument();
  });

  it('keeps the file and type when the upload fails for another reason', async () => {
    answerUploads(refuse(), apiOk({ documentId: 'd1' }));
    const user = await submit();

    expect(await screen.findByRole('alert')).toHaveTextContent('Upload failed.');
    await user.click(screen.getByRole('button', { name: 'Upload' }));

    await waitFor(() => expect(push).toHaveBeenCalled());
  });

  it("leaves refusals to the screen under the app's own QueryProvider", async () => {
    const error = vi.spyOn(toast, 'error');
    answerUploads(refuse('PDF_PASSWORD_REQUIRED'), refuse('PDF_PASSWORD_INCORRECT'));
    const { user } = renderWithProviders(
      <QueryProvider>
        <UploadStatement />
      </QueryProvider>,
    );
    await user.upload(screen.getByLabelText('PDF file'), pdf());
    await user.click(screen.getByRole('button', { name: 'Bank' }));
    await user.click(await screen.findByRole('button', { name: 'Upload' }));
    await user.type(await screen.findByLabelText('Statement password'), 'guess');
    await user.click(unlockButton());

    expect(await screen.findByRole('alert')).toHaveTextContent('Incorrect password.');
    expect(error).not.toHaveBeenCalled();
  });

  it('says when the file was already uploaded', async () => {
    answerUploads(HttpResponse.json({ status: 409, message: 'Duplicate' }, { status: 409 }));

    await submit();

    expect(await screen.findByRole('alert')).toHaveTextContent("You've already uploaded this file.");
    expect(push).not.toHaveBeenCalled();
  });

  it('keeps typing when the saved passwords arrive late', async () => {
    let release = () => {};
    const held = new Promise<void>((resolve) => (release = resolve));
    server.use(
      http.get(apiUrl('/vault'), async () => {
        await held;
        return apiOk({ content: [{ id: 'key-1', label: 'M-Pesa' }] });
      }),
    );
    answerUploads(refuse('PDF_PASSWORD_REQUIRED'));
    const user = await submit();

    await user.type(await screen.findByLabelText('Statement password'), 'gue');
    release();

    expect(await screen.findByRole('button', { name: 'Use a saved password' })).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByLabelText('Statement password')).toHaveValue('gue');
  });

  it("says when the saved passwords can't be loaded", async () => {
    server.use(http.get(apiUrl('/vault'), () => refuse()));
    answerUploads(refuse('PDF_PASSWORD_REQUIRED'));

    await submit();

    expect(await screen.findByText(/couldn't load your saved passwords/)).toBeInTheDocument();
    expect(screen.getByLabelText('Statement password')).toBeInTheDocument();
  });

  it('keeps the chosen file when a drop is refused', async () => {
    renderWithProviders(<UploadStatement />);
    const input = screen.getByLabelText('PDF file');
    expect(input).not.toHaveAttribute('multiple');

    fireEvent.change(input, { target: { files: [pdf()] } });
    expect(await screen.findByText('statement.pdf')).toBeInTheDocument();
    fireEvent.change(input, { target: { files: [new File(['x'], 'photo.png', { type: 'image/png' })] } });

    expect(await screen.findByRole('alert')).toHaveTextContent('Choose a PDF file.');
    expect(screen.getByText('statement.pdf')).toBeInTheDocument();
  });

  const REASON = "This doesn't look like a financial document.";
  const anyway = () => screen.findByRole('button', { name: 'Upload anyway' });

  it('shows why a file was refused and uploads it anyway', async () => {
    answerUploads(refuse('NOT_FINANCIAL', REASON), apiOk({ documentId: 'd1' }));
    const user = await submit('Other document');

    expect(await screen.findByRole('alert')).toHaveTextContent(REASON);
    expect(push).not.toHaveBeenCalled();
    expect(sent[0].has('uploadAnyway')).toBe(false);
    await user.click(await anyway());

    await waitFor(() => expect(push).toHaveBeenCalledWith('/statements'));
    expect(sent[1].get('uploadAnyway')).toBe('true');
    expect(sent[1].get('declaredType')).toBe('OTHER');
  });

  it('uploads a locked file anyway with the typed password and choice to save it', async () => {
    answerUploads(refuse('PDF_PASSWORD_REQUIRED'), refuse('NOT_FINANCIAL', REASON), apiOk({ documentId: 'd1' }));
    const user = await submit();

    await user.type(await screen.findByLabelText('Statement password'), 'secret');
    await user.click(screen.getByRole('checkbox'));
    await user.click(unlockButton());
    expect(await screen.findByRole('alert')).toHaveTextContent(REASON);
    await user.click(await anyway());

    await waitFor(() => expect(push).toHaveBeenCalled());
    expect(sent[2].get('password')).toBe('secret');
    expect(sent[2].get('savePassword')).toBe('false');
    expect(sent[2].get('uploadAnyway')).toBe('true');
  });

  it('forgets the refusal when the file is changed', async () => {
    answerUploads(refuse('NOT_FINANCIAL', REASON), apiOk({ documentId: 'd1' }));
    const user = await submit();
    await anyway();

    await user.upload(screen.getByLabelText('PDF file'), new File(['%PDF'], 'other.pdf', { type: 'application/pdf' }));

    expect(await screen.findByText('other.pdf')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Upload anyway' })).not.toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Upload' }));
    await waitFor(() => expect(push).toHaveBeenCalled());
    expect(sent[1].has('uploadAnyway')).toBe(false);
  });
});
