# Testing

| What | Tool | Where | Command |
|---|---|---|---|
| Unit and component tests | Vitest, React Testing Library, MSW | `*.test.ts(x)` next to the code | `pnpm test` (once), `pnpm test:watch` |
| Browser smoke tests | Playwright (Chromium) | `e2e/*.spec.ts` | `pnpm build && pnpm e2e` |
| Lint | ESLint (`eslint.config.mjs`) | | `pnpm lint` |
| Types | `next typegen` + `tsc --noEmit` | | `pnpm typecheck` |
| API types are current | `openapi-typescript` | `lib/api/schema.d.ts` | `pnpm api:check` |

CI (`.github/workflows/ci.yml`) runs all of them on every pull request to `main`: install with the frozen lockfile, check the API types, lint, typecheck, test, build, then the browser smoke tests. pnpm is the package manager; don't add a `package-lock.json`. You need Node 22.22.2 or later on the 22 line (jsdom 31 and MSW 3 require it) and pnpm 10.33 (`packageManager` in `package.json`). CI uses the newest Node 22 and reads the pnpm version from `packageManager`.

## Unit and component tests

```bash
pnpm test                      # everything, once
pnpm test lib/query            # only files whose path matches
pnpm test:watch                # re-run on save
```

Put a test next to what it tests: `lib/query/use-goals.ts` → `lib/query/use-goals.test.tsx`. Import `describe`, `it`, `expect` and `vi` from `vitest` (there are no globals). The shared set-up is in `test/`:

| File | What it gives you |
|---|---|
| `test/setup.ts` | Runs before every test file: jest-dom matchers, MSW started, `auth()`, `next/cache` and `connection()` (from `next/server`) mocked, `matchMedia` for jsdom. `import 'server-only'` resolves to an empty stub (`test/stubs/`, aliased in `vitest.config.mts`). Before each test, mocks go back to their original implementation (`mockReset`), so a `mockImplementation()` never leaks into the next test. |
| `test/render.tsx` | `renderWithProviders`, `renderHookWithProviders`, `createTestQueryClient`. |
| `test/session.ts` | `testSession()`, `setTestSession()`, `TEST_ACCESS_TOKEN`. |
| `test/api.ts` | `apiUrl('/path')`: the backend URL MSW listens on (`http://api.test/api/v1`). |
| `test/msw/` | The mocked backend: `server`, the default `handlers`, response helpers, and `recordRequests()` (`test/msw/requests.ts`). |
| `test/not-found.ts` | `accessFallbackStatus(promise)`: the status a page, layout or server function rendered with `notFound()` (404), or `null`. |

Examples to copy: `lib/auth/sign-in-errors.test.ts` (a pure function), `lib/query/use-goals.test.tsx` (a React Query hook against MSW) and `app/sign-in/page.test.tsx` (a page).

### How the backend is mocked

The hooks in `lib/query` call the server functions in `lib/api/service`, which call `serverApi` (`lib/api/server-api-client.ts`), which `fetch`es the backend with the session's access token. In a test all of that runs in the test process, and MSW answers the `fetch`. Nothing reaches a real backend.

A request without a handler fails the test, naming it: `Request(s) with no MSW handler: GET http://api.test/api/v1/...`. This also catches the service functions that swallow errors and return built-in fallback data (`vault-service`, parts of `integration-service`).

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

`apiOk(data)` wraps data the way the backend does (`{ code, message, data }`); `apiError(status, message)` returns the backend's error body (`ApiError`: `{ timestamp, status, error, message, path }`, plus `code` for some business-rule errors and `fieldErrors` (`{ field?, message }`) on some 400s; a 401 and 403 carry the same body). Type fixtures and handlers from the API schema, as below, so they can't drift from the backend.

To change the backend for one test only (an error, an empty list), override it with `server.use`. Overrides are removed after each test.

```ts
import { http } from 'msw/http';
import { server } from '@/test/msw/server';

server.use(http.get(apiUrl('/goals/:goalId'), () => apiError(403, 'You do not have access to this goal')));
```

To check what was sent, read it in the handler (`await request.json()`) or listen to `server.events.on('request:start', ...)` with `recordRequests()` from `test/msw/requests.ts`, which lists them as `GET /path?query` (listeners are removed after each test).

Projects and Tasks are parked behind feature flags (`GET /features`, off by default). Their handlers (`test/msw/handlers/projects.ts`, `tasks.ts`) are left out of the default list on purpose, so a request to them with a flag off fails the test. Turn a flag on for one test with `server.use(featuresHandler({ projects: true, tasks: false }), ...projectHandlers)`, and wrap Client Components that read the flags in `<FeaturesProvider features={...}>`.

What tests can't show: in the app, `getFeatures()` (`lib/api/service/feature-service.ts`) makes **one** `GET /features` call per server request however many layouts and pages ask, because it is wrapped in React `cache`. `cache` only dedupes inside a React Server Components render, which unit tests don't have: there every call reaches MSW (the route tests see one per check). That "one call per request" is not unit-tested; keep the `cache` wrapper when you change the service. Server-only code (`feature-service.test.ts`) runs in Vitest's node environment (`// @vitest-environment node` at the top), because in jsdom Next.js picks the browser version of helpers such as `unstable_rethrow`.

### Testing something that needs a session

Tests start signed out. `@/lib/auth/auth` is mocked for every test, so `auth()` returns the session you set, and no Keycloak or Next.js server is needed.

- **Components and hooks:** pass `session` to the render helper. It goes to next-auth's `SessionProvider` (for `useSession()`) and to the mocked server-side `auth()` (for `serverApi` and pages), so both agree.

  ```tsx
  const { user } = renderWithProviders(<GoalList />, { session: testSession() });
  const { result } = renderHookWithProviders(() => useGoalDetails('goal-1'), { session: testSession() });
  ```

- **Variations:** `testSession({ user: { id: 'user-2', roles: ['admin'] } })`. A session whose access token could not be refreshed: `testSession({ error: 'RefreshAccessTokenError' })`; like the real one, it has no access token, so `serverApi` redirects to `/` without calling the backend. Signed out: `session: null`. Leave `session` out to keep the session already set with `setTestSession()` (signed out if none).
- **Server Components and server functions** called directly: `setTestSession(testSession())` before calling them.
- **Pages** (`app/**/page.tsx`) are async Server Components. Call the function with its props, then render what it returns:

  ```tsx
  const ui = await GoalPage({ params: Promise.resolve({ id: 'goal-1' }), searchParams: Promise.resolve({}) });
  renderWithProviders(ui, { session: testSession() });
  ```

  This works while the page's children are not async Server Components themselves; Vitest can't render those, so cover such pages with a browser test instead (see the Next.js testing guide in `node_modules/next/dist/docs/01-app/02-guides/testing/`).

- **Not found:** `notFound()` throws. Assert on it with `expect(await accessFallbackStatus(ProjectsPage(props))).toBe(404)` (`test/not-found.ts`).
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

`renderWithProviders` uses a fresh QueryClient per test with React Query's retries off. Options a hook sets itself (such as `retry: 1`) still apply. Pass your own `queryClient` to pre-fill or inspect the cache.

**Requests in flight.** A test must not end while its requests are still running (a list rendered from server data refetches in the background, for example), or they land in the next test. `test/setup.ts` counts requests in flight (started, not yet answered or aborted) and, after each test, waits for none before it resets MSW; one still running after 2 s fails the test by name. Better still, wait for them in the test, with the helpers in `test/render.tsx`:

- `await waitForQueries(queryClient, ['projects'])`: the queries under that key have loaded (or failed) and aren't fetching. Without a key, all enabled queries.
- `expectQueryNotFetched(queryClient, ['projects', 'options'])`: that query never fetched (absent, or disabled and empty). Effects have run when `render` returns, so there is nothing to wait for: don't sleep, and don't `waitFor` a request list that passes at the first match.

### Testing backend errors

A 4xx from the backend shows at once. A 5xx or a network error does not: `serverApi` retries it three times and waits 1 s, 2 s and 4 s in between, so the test would take about 7 s. Fake those timers and move them forward:

```ts
afterEach(() => {
  vi.useRealTimers();
});

it('reports a server error', async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  server.use(http.get(apiUrl('/goals/:goalId'), () => apiError(500, 'Database unavailable')));

  const { result } = renderHookWithProviders(() => useGoalDetails('goal-1'), { session: testSession() });

  await vi.waitFor(
    async () => {
      await vi.advanceTimersByTimeAsync(1_000);
      expect(result.current.isError).toBe(true);
    },
    { timeout: 2_000 },
  );
});
```

The 5xx test in `lib/query/use-goals.test.tsx` uses this and runs in well under a second.

## Browser smoke tests (Playwright)

```bash
pnpm exec playwright install chromium   # once per machine
pnpm build
pnpm e2e                                # pnpm e2e --ui to debug
```

`pnpm e2e` starts the production build with `next start` on port **3102** and runs `e2e/*.spec.ts` in Chromium. It fails if something already listens on 3102, so it never tests the wrong server. Never run it on 3000.

The server gets **dummy** values (`playwright.config.ts`): `AUTH_URL` (the 3102 address), `AUTH_SECRET`, `AUTH_TRUST_HOST`, `KEYCLOAK_ISSUER`, `KEYCLOAK_CLIENT_ID`, `KEYCLOAK_CLIENT_SECRET`, `API_BASE_URL` and `NEXT_TELEMETRY_DISABLED`. For these keys a value in `.env.local` is ignored, and Auth.js reads `AUTH_URL` and `AUTH_SECRET` before `NEXTAUTH_URL` and `NEXTAUTH_SECRET`, so a copied `.env.local` can't send redirects to another server. Any other key in `.env.local` still loads. Nobody can sign in with these values, so browser tests cover signed-out behaviour only: public pages render, protected routes redirect (to `/`). Test signed-in screens with Vitest, a test session and MSW.

On failure, traces are kept in `test-results/` (`pnpm exec playwright show-trace <path>`); in CI the report is uploaded as the `playwright-report` artifact.

## Lint and types

- `pnpm lint` runs ESLint on the whole repository with `eslint.config.mjs` (`next lint` no longer exists in Next.js 16). `pnpm lint:fix` applies safe fixes.
- Lint debt: `lintDebt` in `eslint.config.mjs` lists existing files whose old errors only warn, rule by rule (task T007). It must only shrink: delete a file's entry when you fix it, and never add one. New files get the full rules.
- `pnpm typecheck` generates Next.js route types (`next typegen`) and runs `tsc --noEmit`, including the tests.

## Types from the API contract

The backend (onserve) describes its API in `openapi/openapi.json`, generated from its code and checked by its tests. This repo keeps a copy and generates TypeScript types from it, so request and response types are never written by hand.

| File | What it is |
|---|---|
| `lib/api/openapi.json` | Copy of onserve's `openapi/openapi.json`. Don't edit it; run `pnpm api:sync`. |
| `lib/api/schema.d.ts` | Generated from the copy by `openapi-typescript`. Don't edit it; run `pnpm api:types`. Not linted. |
| `lib/api/types.ts` | Helpers to read it: `Schema<'GoalResponse'>`, `ApiData<'getGoalById'>`, `RequestBody<'createGoal'>`, `QueryParams<'getGoalsPaginated'>`, `PathParams<'getGoalById'>`, `ResponseBody<'getGoalById'>`, `ApiErrorBody`. |

**When the backend changes an endpoint** (in the same task, one pull request per repo):

```bash
pnpm api:sync    # copies ../onserve/openapi/openapi.json; another checkout: OPENAPI_SPEC=path/to/openapi.json pnpm api:sync
                 # prints the onserve commit and the sha256 of the copy: put both in the pull request
pnpm api:types   # regenerates lib/api/schema.d.ts
pnpm typecheck   # shows every service, component and MSW fixture the change breaks
```

Commit both files. CI runs `pnpm api:check` (`api:types`, then checks that git sees no change to `schema.d.ts` or `openapi.json`, deleted or untracked included), so a `schema.d.ts` that doesn't match `openapi.json` fails the build. CI can't compare the copy with onserve itself (that repository is private): the onserve commit and sha256 that `api:sync` prints go in the pull request body, and the reviewer checks them against the backend PR. The names in the types are the backend's: schema names (`GoalResponse`, `GoalListView`) and `operationId`s (the controller method names, such as `getGoalById`). In the backend, `openapi/README.md` says how to regenerate its side.

**The pattern** (see `lib/api/service/goal-service.ts`, the worked example). Name each type after the operation or schema it comes from, and export the aliases the components use:

```ts
'use server';
import { serverApi } from '@/lib/api/server-api-client';
import type { ApiData, RequestBody, Schema } from '@/lib/api/types';

export type Goal = Schema<'GoalResponse'>;
export type GoalRequest = RequestBody<'createGoal'>;

export async function getGoalDetails(goalId: string): Promise<Goal> {
  // ApiData is the `data` of the { code, message, data } wrapper, which serverApi unwraps.
  const response = await serverApi.get<ApiData<'getGoalById'>>(`/goals/${goalId}`);
  return response.data;
}
```

MSW handlers and fixtures use the same types (see `test/msw/handlers/goals.ts`). `MockBody<'operationId'>` is the operation's success body or the error body, so `apiOk(...)` with the wrong shape fails `pnpm typecheck`:

```ts
export const goalFixtures: Schema<'GoalResponse'>[] = [ /* ... */ ];

http.get<PathParams<'getGoalById'>, never, MockBody<'getGoalById'>>(
  apiUrl('/goals/:id'),
  ({ request, params }) => { /* return apiOk(goal) or apiError(404, ...) */ },
);
```

Always build handler responses with `apiOk`, `apiError` or `HttpResponse.json`: a plain `Response` or `Response.json(...)` skips the body type check.

`test/msw/handlers/contract.test.ts` fails when a handler mocks an endpoint that isn't in `lib/api/openapi.json`, so mocks of removed or renamed endpoints don't linger.

Things to know:

- A response field is optional (`field?: T`) unless the backend marks it required (`@Schema(requiredMode = REQUIRED)` on the DTO; ask for it in the backend task when a field is always sent). Nullability isn't described: treat optional fields as possibly missing or `null`.
- `ApiData<'op'>` is the `data` of wrapped responses, and `void` for a 204 without a body (`deleteGoal`). For the unwrapped ones it is the whole body: `GET /features`, `GET /users/me` and `/users/{id}`, `POST /agent/chat`, `PUT /projects/{id}`, `PUT /tasks/{id}`, `GET /projects/options`, and `DELETE /documents/{id}` (a `{ success, message }` map).
- A `'use server'` file may only export async functions at runtime; `export type` is fine (types are erased).
- Other service files still have hand-written types. Each task converts the services it touches to this pattern.
