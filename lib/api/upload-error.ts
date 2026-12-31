/** A refused upload, with the backend's error `code` when it sent one. */
export class UploadError extends Error {
  constructor(
    public status: number,
    message: string,
    public code?: string,
  ) {
    super(message);
    this.name = 'UploadError';
  }
}

export type UploadProblem = 'password-required' | 'password-incorrect' | 'unreadable' | 'duplicate' | 'not-financial' | 'other';

export function uploadProblem(error: unknown): UploadProblem {
  if (!(error instanceof Error)) return 'other';
  const code = error instanceof UploadError ? error.code : undefined;
  // The only refusal with this status, and it has no code.
  if (error instanceof UploadError && error.status === 409) return 'duplicate';
  if (code === 'PDF_PASSWORD_REQUIRED') return 'password-required';
  if (code === 'PDF_PASSWORD_INCORRECT') return 'password-incorrect';
  if (code === 'PDF_UNREADABLE') return 'unreadable';
  if (code === 'NOT_FINANCIAL') return 'not-financial';
  // A backend without error codes says this for both a missing and a wrong password.
  if (error.message.includes('Invalid credentials. Try again')) return 'password-required';
  return 'other';
}
