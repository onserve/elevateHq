# Testing

| What | Tool | Where | Command |
|---|---|---|---|
| Unit and component tests | Vitest, React Testing Library, MSW | `*.test.ts(x)` next to the code | `pnpm test` (once), `pnpm test:watch` |
| Browser smoke tests | Playwright (Chromium) | `e2e/*.spec.ts` | `pnpm build && pnpm e2e` |
| Lint | ESLint (`eslint.config.mjs`) | | `pnpm lint` |
| Types | `next typegen` + `tsc --noEmit` | | `pnpm typecheck` |

CI (`.github/workflows/ci.yml`) runs all of them on every pull request to `main`: install with the frozen lockfile, lint, typecheck, test, build, then the browser smoke tests. pnpm is the package manager; don't add a `package-lock.json`.

## Unit and component tests

```bash
pnpm test                      # everything, once
pnpm test lib/query            # only files whose path matches
pnpm test:watch                # re-run on save
```

Put a test next to what it tests: `lib/query/use-goals.ts` → `lib/query/use-goals.test.tsx`. Import `describe`, `it`, `expect` and `vi` from `vitest` (there are no globals). The shared set-up is in `test/`:

| File | What it gives you |
|---|---|
| `test/setup.ts` | Runs before every test file: jest-dom matchers, MSW started, `auth()` and `next/cache` mocked, `matchMedia` for jsdom. |
| `test/render.tsx` | `renderWithProviders`, `renderHookWithProviders`, `createTestQueryClient`. |
| `test/session.ts` | `testSession()`, `setTestSession()`, `TEST_ACCESS_TOKEN`. |
| `test/api.ts` | `apiUrl('/path')`: the backend URL MSW listens on (`http://api.test/api/v1`). |
| `test/msw/` | The mocked backend: `server`, the default `handlers`, and response helpers. |

Examples to copy: `lib/auth/sign-in-errors.test.ts` (a pure function), `lib/query/use-goals.test.tsx` (a React Query hook against MSW) and `app/sign-in/page.test.tsx` (a page).

### How the backend is mocked

The hooks in `lib/query` call the server functions in `lib/api/service`, which call `serverApi` (`lib/api/server-api-client.ts`), which `fetch`es the backend with the session's access token. In a test all of that runs in the test process, and MSW answers the `fetch`. Nothing reaches a real backend.

Any request without a handler fails the test with `[MSW] Error: intercepted a request without a matching request handler`. One catch: a few service functions (`vault-service`, parts of `integration-service`) catch every error and return built-in fallback data, so a missing handler there only shows up as that MSW error in the output. Read it.

### Adding an MSW handler

Handlers live in `test/msw/handlers/`, one file per feature. Each exports its handlers and the fixtures they serve, so tests can assert on the same data.

1. Create `test/msw/handlers/<feature>.ts` (see `goals.ts`):

   ```ts
   import { http } from 'msw/http';
   import { apiUrl } from '../../api';
   import { apiError, apiOk, requireAuth } from '../responses';

   export const statementFixtures = [{ id: 'st-1', accountName: 'M-PESA' }];

   export const statementHandlers = [
     http.get(apiUrl('/statements/:id'), ({ request, params }) => {
       const denied = requireAuth(request); // 401 without the test token, like the backend
       if (denied) return denied;
       const statement = statementFixtures.find((s) => s.id === params.id);
       return statement ? apiOk(statement) : apiError(404, `Statement not found with id: ${params.id}`);
     }),
   ];
   ```

2. Add the list to `test/msw/handlers/index.ts`: `export const handlers = [...goalHandlers, ...statementHandlers];`

`apiOk(data)` wraps data the way the backend does (`{ code, message, data }`); `apiError(status, message)` returns the backend's error body (`{ status, error, message, path }`). Use the real response shapes; when the API contract pipeline (task T005) exists, use its generated types for fixtures.

To change the backend for one test only (an error, an empty list), override it with `server.use`. Overrides are removed after each test.

```ts
import { http } from 'msw/http';
import { server } from '@/test/msw/server';

server.use(http.get(apiUrl('/goals/:goalId'), () => apiError(403, 'You do not have access to this goal')));
```

To check what was sent, read it in the handler (`await request.json()`) or listen to `server.events.on('request:start', ...)` (listeners are removed after each test; see `recordRequests` in `use-goals.test.tsx`).

### Testing something that needs a session

Tests start signed out. `@/lib/auth/auth` is mocked for every test, so `auth()` returns the session you set, and no Keycloak or Next.js server is needed.

- **Components and hooks:** pass `session` to the render helper. It goes to next-auth's `SessionProvider` (for `useSession()`) and to the mocked server-side `auth()` (for `serverApi` and pages), so both agree.

  ```tsx
  const { user } = renderWithProviders(<GoalList />, { session: testSession() });
  const { result } = renderHookWithProviders(() => useGoalDetails('goal-1'), { session: testSession() });
  ```

- **Variations:** `testSession({ user: { id: 'user-2', roles: ['admin'] } })`, or an expired session: `testSession({ error: 'RefreshAccessTokenError' })`. Signed out: `session: null` (the default).
- **Server Components and server functions** called directly: `setTestSession(testSession())` before calling them.
- **Pages** (`app/**/page.tsx`) are async Server Components. Call the function with its props, then render what it returns:

  ```tsx
  const ui = await GoalPage({ params: Promise.resolve({ id: 'goal-1' }), searchParams: Promise.resolve({}) });
  renderWithProviders(ui, { session: testSession() });
  ```

  This works while the page's children are not async Server Components themselves; Vitest can't render those, so cover such pages with a browser test instead (see the Next.js testing guide in `node_modules/next/dist/docs/01-app/02-guides/testing/`).

- **Redirects:** `redirect()` throws. To assert on it, mock it as in `app/sign-in/page.test.tsx`.
- **Client components using `useRouter`, `usePathname` or `useSearchParams`** need the App Router, which tests don't have. Mock what the component uses, at the top of the test file:

  ```ts
  // vi.mock runs before the imports, so create what it uses with vi.hoisted.
  const { push } = vi.hoisted(() => ({ push: vi.fn() }));
  vi.mock('next/navigation', async (importOriginal) => ({
    ...(await importOriginal<typeof import('next/navigation')>()),
    useRouter: () => ({ push, replace: vi.fn(), refresh: vi.fn(), back: vi.fn(), forward: vi.fn(), prefetch: vi.fn() }),
    usePathname: () => '/goals',
    useSearchParams: () => new URLSearchParams(),
  }));
  ```

`renderWithProviders` uses a fresh QueryClient per test with retries off, so an error shows at once. Options a hook sets itself (such as `retry: 1`) still apply. Pass your own `queryClient` to pre-fill or inspect the cache.

## Browser smoke tests (Playwright)

```bash
pnpm exec playwright install chromium   # once per machine
pnpm build
pnpm e2e                                # pnpm e2e --ui to debug
```

`pnpm e2e` starts the production build with `next start` on port **3102** and runs `e2e/*.spec.ts` in Chromium. It fails if something already listens on 3102, so it never tests the wrong server. Never run it on 3000.

The server gets **dummy** auth values (`playwright.config.ts`), which take precedence over `.env.local`. Nobody can sign in with them, so browser tests cover signed-out behaviour only: public pages render, protected routes redirect. Test signed-in screens with Vitest, a test session and MSW.

On failure, traces are kept in `test-results/` (`pnpm exec playwright show-trace <path>`); in CI the report is uploaded as the `playwright-report` artifact.

## Lint and types

- `pnpm lint` runs ESLint on the whole repository with `eslint.config.mjs` (`next lint` no longer exists in Next.js 16). `pnpm lint:fix` applies safe fixes.
- Lint debt: `lintDebt` in `eslint.config.mjs` lists existing files whose old errors only warn, rule by rule (task T007). It must only shrink: delete a file's entry when you fix it, and never add one. New files get the full rules.
- `pnpm typecheck` generates Next.js route types (`next typegen`) and runs `tsc --noEmit`, including the tests.
