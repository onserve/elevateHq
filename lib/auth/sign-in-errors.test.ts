import { describe, expect, it } from 'vitest';
import { signInErrorMessage } from './sign-in-errors';

const FALLBACK = 'Something went wrong signing you in. Please try again.';

describe('signInErrorMessage', () => {
  it('returns null when there is no error', () => {
    expect(signInErrorMessage(undefined)).toBeNull();
    expect(signInErrorMessage('')).toBeNull();
  });

  it('maps known Auth.js codes to their message', () => {
    expect(signInErrorMessage('OAuthCallbackError')).toBe(
      'Sign-in was cancelled or did not finish. Please try again.',
    );
    expect(signInErrorMessage('AccessDenied')).toBe(
      'Your account is not allowed to sign in. If you think this is a mistake, contact support.',
    );
    expect(signInErrorMessage('MissingCSRF')).toBe('Your sign-in session expired. Please try again.');
  });

  it('uses the first value when ?error= is repeated', () => {
    expect(signInErrorMessage(['MissingCSRF', 'AccessDenied'])).toBe(
      'Your sign-in session expired. Please try again.',
    );
  });

  it('never echoes an unknown code, only the generic message', () => {
    const crafted = '<b>Your account is locked, call 0700000000</b>';
    expect(signInErrorMessage(crafted)).toBe(FALLBACK);
  });

  it('does not treat inherited object keys as known codes', () => {
    expect(signInErrorMessage('toString')).toBe(FALLBACK);
    expect(signInErrorMessage('__proto__')).toBe(FALLBACK);
    expect(signInErrorMessage('constructor')).toBe(FALLBACK);
  });
});
