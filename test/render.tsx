import { QueryClient, QueryClientProvider, type QueryKey } from '@tanstack/react-query';
import {
  render,
  renderHook,
  waitFor,
  type RenderHookOptions,
  type RenderOptions,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { Session } from 'next-auth';
import type { ReactElement, ReactNode } from 'react';
import { expect } from 'vitest';
import { SessionProvider } from '@/components/providers/session-provider';
import { ThemeProvider } from '@/components/providers/theme-provider';
import { getTestSession, setTestSession } from './session';

/**
 * A QueryClient for one test: no retries (an error shows at once) and no
 * garbage collection timers. Options a hook sets itself, such as `retry: 1`,
 * still apply.
 */
export function createTestQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: Infinity },
      mutations: { retry: false },
    },
  });
}

export interface ProviderOptions {
  /**
   * The signed-in session, e.g. `testSession()`, or `null` for signed out.
   * Used by `useSession()` and by the mocked server-side `auth()`. Left out:
   * the session already set with `setTestSession()` (signed out if none).
   */
  session?: Session | null;
  /** Pass one to inspect or pre-fill the cache. Default: a new test client. */
  queryClient?: QueryClient;
  /** Default 'light'. */
  theme?: 'light' | 'dark';
}

function setUp(options: ProviderOptions) {
  const session = 'session' in options ? (options.session ?? null) : getTestSession();
  const { queryClient = createTestQueryClient(), theme = 'light' } = options;
  setTestSession(session);

  function Providers({ children }: { children: ReactNode }) {
    return (
      <ThemeProvider attribute="class" defaultTheme={theme} enableSystem={false} disableTransitionOnChange>
        <SessionProvider session={session}>
          <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
        </SessionProvider>
      </ThemeProvider>
    );
  }

  return { Providers, queryClient };
}

/** The options meant for Testing Library, without ours. */
function withoutProviderOptions<T extends ProviderOptions>(options: T): Omit<T, keyof ProviderOptions> {
  const rest = { ...options };
  delete rest.session;
  delete rest.queryClient;
  delete rest.theme;
  return rest;
}

/**
 * Renders a component inside the app's providers (theme, session, React
 * Query), like app/layout.tsx does. Returns Testing Library's result plus the
 * QueryClient and a user-event instance.
 */
export function renderWithProviders(
  ui: ReactElement,
  options: ProviderOptions & Omit<RenderOptions, 'wrapper' | 'queries'> = {},
) {
  const { Providers, queryClient } = setUp(options);
  const user = userEvent.setup();
  return { user, queryClient, ...render(ui, { wrapper: Providers, ...withoutProviderOptions(options) }) };
}

/** Like `renderWithProviders`, for a hook (e.g. the ones in lib/query). */
export function renderHookWithProviders<Result, Props>(
  hook: (props: Props) => Result,
  options: ProviderOptions & Omit<RenderHookOptions<Props>, 'wrapper' | 'queries'> = {},
) {
  const { Providers, queryClient } = setUp(options);
  return { queryClient, ...renderHook(hook, { wrapper: Providers, ...withoutProviderOptions(options) }) };
}

/**
 * Waits until the queries whose key starts with `queryKey` (all queries if left out) have
 * finished: loaded or failed, and not fetching. Disabled queries are skipped. With a key, at
 * least one enabled query must match. Use it when a component fetches in the background (for
 * example a list rendered from server data that refetches), so the test doesn't end mid-request.
 */
export async function waitForQueries(queryClient: QueryClient, queryKey?: QueryKey) {
  await waitFor(() => {
    const queries = queryClient
      .getQueryCache()
      .findAll(queryKey ? { queryKey } : {})
      .filter((query) => !query.isDisabled());
    if (queryKey) expect(queries.length, `no enabled query for ${JSON.stringify(queryKey)}`).toBeGreaterThan(0);
    for (const query of queries) {
      expect(query.state.fetchStatus, JSON.stringify(query.queryKey)).toBe('idle');
      expect(query.state.status, JSON.stringify(query.queryKey)).not.toBe('pending');
    }
  });
}

/**
 * Asserts that the query `queryKey` never fetched: it isn't in the cache, or it is there but
 * disabled and empty. Effects have run once `render` returns, so an enabled query would already
 * be fetching: no need to wait.
 */
export function expectQueryNotFetched(queryClient: QueryClient, queryKey: QueryKey) {
  for (const query of queryClient.getQueryCache().findAll({ queryKey, exact: true })) {
    expect(query.isDisabled(), `${JSON.stringify(queryKey)} is enabled`).toBe(true);
    expect(query.state.fetchStatus).toBe('idle');
    expect(query.state.dataUpdatedAt).toBe(0);
  }
}
