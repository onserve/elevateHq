import { expect, test } from '@playwright/test';

test.describe('signed out', () => {
  test('the landing page renders with its sign-in and sign-up links', async ({ page }) => {
    await page.goto('/');

    await expect(page).toHaveTitle(/ElevateHQ/);
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Stop reading');
    await expect(page.getByRole('link', { name: 'Sign in', exact: true })).toHaveAttribute('href', '/sign-in');
    await expect(page.getByRole('link', { name: 'Get started', exact: true })).toHaveAttribute('href', '/sign-up');
  });

  test('the sign-in page renders both sign-in options', async ({ page }) => {
    await page.goto('/sign-in');

    await expect(page.getByRole('heading', { name: 'Sign in to ElevateHQ' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Continue with Google' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Sign in with email and password' })).toBeVisible();
    // Scoped to <main>: Next.js adds its own (empty) role="alert" route announcer.
    await expect(page.getByRole('main').getByRole('alert')).toHaveCount(0);
  });

  test('the sign-in page explains an error sent back by Auth.js', async ({ page }) => {
    await page.goto('/sign-in?error=OAuthCallbackError');

    await expect(page.getByRole('main').getByRole('alert')).toHaveText(
      'Sign-in was cancelled or did not finish. Please try again.',
    );
  });

  test('the sign-up page renders both sign-up options', async ({ page }) => {
    await page.goto('/sign-up');

    await expect(page.getByRole('heading', { name: 'Create your ElevateHQ account' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Sign up with Google' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Sign up with email' })).toBeVisible();
  });

  for (const [from, to] of [
    ['/documents', '/statements'],
    ['/documents/doc-1', '/statements/doc-1'],
  ]) {
    test(`the old URL ${from} redirects to ${to}`, async ({ request }) => {
      const response = await request.get(from, { maxRedirects: 0 });

      expect(response.status()).toBe(308);
      expect(response.headers().location).toBe(to);
    });
  }

  // proxy.ts sends a signed-out visitor of any non-public route to the landing
  // page (/), which links to sign-in and sign-up.
  for (const path of ['/dashboard', '/statements', '/settings']) {
    test(`a protected route (${path}) redirects to the landing page`, async ({ page }) => {
      const response = await page.goto(path);

      await expect(page).toHaveURL('/');
      expect(response?.request().redirectedFrom()?.url()).toBe(new URL(path, page.url()).href);
      await expect(page.getByRole('heading', { level: 1 })).toContainText('Stop reading');
    });
  }
});
