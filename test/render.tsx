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
import { setTestSession } from './session';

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
   * The signed-in session, e.g. `testSession()`. Default `null` (signed out).
   * Used by `useSession()` and by the mocked server-side `auth()`.
   */
  session?: Session | null;
  /** Pass one to inspect or pre-fill the cache. Default: a new test client. */
  queryClient?: QueryClient;
  /** Default 'light'. */
  theme?: 'light' | 'dark';
}

function setUp({ session = null, queryClient = createTestQueryClient(), theme = 'light' }: ProviderOptions) {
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

/**
 * Renders a component inside the app's providers (theme, session, React
 * Query), like app/layout.tsx does. Returns Testing Library's result plus the
 * QueryClient and a user-event instance.
 */
export function renderWithProviders(
  ui: ReactElement,
  options: ProviderOptions & Omit<RenderOptions, 'wrapper' | 'queries'> = {},
) {
  const { session, queryClient: client, theme, ...renderOptions } = options;
  const { Providers, queryClient } = setUp({ session, queryClient: client, theme });
  const user = userEvent.setup();
  return { user, queryClient, ...render(ui, { wrapper: Providers, ...renderOptions }) };
}

/** Like `renderWithProviders`, for a hook (e.g. the ones in lib/query). */
export function renderHookWithProviders<Result, Props>(
  hook: (props: Props) => Result,
  options: ProviderOptions & Omit<RenderHookOptions<Props>, 'wrapper' | 'queries'> = {},
) {
  const { session, queryClient: client, theme, ...hookOptions } = options;
  const { Providers, queryClient } = setUp({ session, queryClient: client, theme });
  return { queryClient, ...renderHook(hook, { wrapper: Providers, ...hookOptions }) };
}
