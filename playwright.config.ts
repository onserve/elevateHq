import { defineConfig, devices } from '@playwright/test';

/**
 * Browser smoke tests against a production build (`pnpm build` first).
 * See TESTING.md.
 */

const PORT = 3102;
const baseURL = `http://localhost:${PORT}`;

/**
 * Dummy values only: Auth.js needs them to start, and nothing here can sign
 * anyone in. Port 9 is the discard port, so a stray call to Keycloak or the
 * backend fails at once.
 *
 * Next.js never replaces a variable that is already set in the environment,
 * so for each key below a value in .env.local is ignored. Auth.js reads
 * AUTH_URL before NEXTAUTH_URL and AUTH_SECRET before NEXTAUTH_SECRET, so a
 * copied .env.local can't point redirects at another server (such as a dev
 * server on :3000). Other keys in .env.local still load.
 */
const dummyEnv = {
  AUTH_URL: baseURL,
  AUTH_SECRET: 'e2e-dummy-auth-secret-not-a-real-secret',
  AUTH_TRUST_HOST: 'true',
  KEYCLOAK_ISSUER: 'http://127.0.0.1:9/realms/e2e-dummy',
  KEYCLOAK_CLIENT_ID: 'elevatehq-e2e-dummy',
  KEYCLOAK_CLIENT_SECRET: 'e2e-dummy-client-secret',
  API_BASE_URL: 'http://127.0.0.1:9/api/v1',
  NEXT_TELEMETRY_DISABLED: '1',
};

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL,
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    command: `pnpm exec next start -p ${PORT}`,
    url: baseURL,
    env: dummyEnv,
    // Never test whatever else happens to be on the port (a dev server with
    // real credentials, say): fail instead.
    reuseExistingServer: false,
    timeout: 60_000,
  },
});
