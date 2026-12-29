import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw/http';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { apiUrl } from '@/test/api';
import { apiOk } from '@/test/msw/responses';
import { server } from '@/test/msw/server';
import { renderWithProviders } from '@/test/render';
import { setTestSession, testSession } from '@/test/session';
import { DocumentUploadZone } from './document-upload-zone';

function refuse(message: string, code?: string) {
  return HttpResponse.json({ status: 400, message, code }, { status: 400 });
}

/** Answers the uploads in order. */
function answerUploads(...responses: Response[]) {
  server.use(http.post(apiUrl('/documents/upload'), () => responses.shift()));
}

async function chooseFile() {
  const user = userEvent.setup();
  const { container } = renderWithProviders(<DocumentUploadZone />);
  screen.getByRole('combobox').focus();
  await user.keyboard('{Enter}');
  await user.click(await screen.findByRole('option', { name: 'M-Pesa' }));
  const input = container.querySelector('input[type="file"]') as HTMLInputElement;
  await user.upload(input, new File(['%PDF'], 'statement.pdf', { type: 'application/pdf' }));
  return user;
}

async function unlock(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByPlaceholderText('Enter document password'), 'guess');
  await user.click(screen.getByRole('button', { name: /Unlock & Upload/ }));
}

describe('DocumentUploadZone', () => {
  beforeEach(() => {
    setTestSession(testSession());
    Element.prototype.scrollIntoView = () => {};
    Element.prototype.hasPointerCapture = () => false;
    // Node's fetch can't send jsdom's FormData (the request never leaves). The multipart
    // request itself is tested in document-service.test.ts, in the node environment.
    vi.stubGlobal('FormData', URLSearchParams);
  });

  it('asks for the password, says when it is wrong, then uploads', async () => {
    answerUploads(
      refuse('This PDF is locked.', 'PDF_PASSWORD_REQUIRED'),
      refuse('That password did not open the PDF.', 'PDF_PASSWORD_INCORRECT'),
      apiOk({ documentId: 'd1' }),
    );
    const user = await chooseFile();

    expect(await screen.findByText('Password Protected')).toBeInTheDocument();
    await unlock(user);
    expect(await screen.findByText('Incorrect password. Please try again.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Unlock & Upload/ }));

    expect(await screen.findByText('Choose Files')).toBeInTheDocument();
  });

  it('still asks for the password when the backend sends no code', async () => {
    answerUploads(refuse('Incorrect or missing PDF password'));

    await chooseFile();

    expect(await screen.findByText('Password Protected')).toBeInTheDocument();
  });

  it("says the file can't be read", async () => {
    answerUploads(refuse('Unreadable', 'PDF_UNREADABLE'));

    await chooseFile();

    expect(await screen.findByText(/This file can't be read/)).toBeInTheDocument();
    expect(screen.queryByText('Password Protected')).not.toBeInTheDocument();
  });

  it('leaves the password step when the unlocked file turns out unreadable', async () => {
    answerUploads(
      refuse('This PDF is locked.', 'PDF_PASSWORD_REQUIRED'),
      refuse('Unreadable', 'PDF_UNREADABLE'),
    );
    const user = await chooseFile();

    await screen.findByText('Password Protected');
    await unlock(user);

    expect(await screen.findByText(/This file can't be read/)).toBeInTheDocument();
    expect(screen.queryByText('Password Protected')).not.toBeInTheDocument();
  });
});
