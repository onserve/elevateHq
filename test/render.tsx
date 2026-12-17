import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  render,
  renderHook,
  type RenderHookOptions,
  type RenderOptions,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { Session } from 'next-auth';
import type { ReactElement, ReactNode } from 'react';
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
