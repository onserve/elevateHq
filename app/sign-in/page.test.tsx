import { screen } from '@testing-library/react';
import { redirect } from 'next/navigation';
import { describe, expect, it, vi } from 'vitest';
import { renderWithProviders } from '@/test/render';
import { setTestSession, testSession } from '@/test/session';
import SignInPage from './page';

// The page redirects signed-in users. Keep the real module, but record the
// redirect instead of throwing Next.js's internal redirect error.
vi.mock('next/navigation', async (importOriginal) => ({
  ...(await importOriginal<typeof import('next/navigation')>()),
  redirect: vi.fn(() => {
    throw new Error('redirected');
  }),
}));

/** The page is an async Server Component: await it, then render what it returns. */
async function renderSignIn(error?: string | string[]) {
  const ui = await SignInPage({ searchParams: Promise.resolve({ error }) });
  return renderWithProviders(ui);
}

describe('Sign-in page', () => {
  it('offers Google and email sign-in, with no error shown', async () => {
    await renderSignIn();

    expect(screen.getByRole('heading', { name: 'Sign in to ElevateHQ' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Continue with Google' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Sign in with email and password' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Create an account' })).toHaveAttribute('href', '/sign-up');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('explains a cancelled sign-in when Auth.js sends ?error=OAuthCallbackError', async () => {
    await renderSignIn('OAuthCallbackError');

    expect(screen.getByRole('alert')).toHaveTextContent(
      'Sign-in was cancelled or did not finish. Please try again.',
    );
  });

  it('shows the generic message for an unknown code and never renders the code', async () => {
    await renderSignIn('<script>alert(1)</script>');

    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent('Something went wrong signing you in. Please try again.');
    expect(alert).not.toHaveTextContent('script');
  });

  it('sends a signed-in user to the dashboard instead of showing the page', async () => {
    setTestSession(testSession());

    await expect(SignInPage({ searchParams: Promise.resolve({}) })).rejects.toThrow('redirected');
    expect(redirect).toHaveBeenCalledWith('/dashboard');
  });

  it('shows the page again when the session could not be refreshed', async () => {
    setTestSession(testSession({ error: 'RefreshAccessTokenError' }));

    await renderSignIn();

    expect(redirect).not.toHaveBeenCalled();
    expect(screen.getByRole('heading', { name: 'Sign in to ElevateHQ' })).toBeInTheDocument();
  });
});
