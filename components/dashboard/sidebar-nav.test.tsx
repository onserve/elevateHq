import { screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { FeaturesProvider } from '@/components/providers/features-provider';
import type { Features } from '@/lib/features';
import { renderWithProviders } from '@/test/render';
import { testSession } from '@/test/session';
import { MobileNav } from './mobile-nav';
import { SidebarNav } from './sidebar-nav';

const route = vi.hoisted(() => ({ pathname: '/dashboard' }));

// Both navs highlight the current route with usePathname(), which needs the App Router.
vi.mock('next/navigation', async (importOriginal) => ({
  ...(await importOriginal<typeof import('next/navigation')>()),
  usePathname: () => route.pathname,
}));

function linkNames() {
  return within(screen.getByRole('navigation'))
    .getAllByRole('link')
    .map((link) => link.textContent);
}

function renderNav(ui: React.ReactElement, features?: Features) {
  return renderWithProviders(features ? <FeaturesProvider features={features}>{ui}</FeaturesProvider> : ui, {
    session: testSession(),
  });
}

beforeEach(() => {
  route.pathname = '/dashboard';
});

describe.each([
  ['SidebarNav', <SidebarNav key="s" />],
  ['MobileNav', <MobileNav key="m" />],
])('%s active item', (_name, nav) => {
  it.each(['/statements', '/statements/doc-1'])('marks only Statements on %s', (pathname) => {
    route.pathname = pathname;
    renderNav(nav);

    const current = screen.getAllByRole('link').filter((link) => link.hasAttribute('aria-current'));
    expect(current.map((link) => link.textContent)).toEqual(['Statements']);
    expect(current[0]).toHaveAttribute('href', '/statements');
  });

  it('marks nothing on a route that only shares a prefix', () => {
    route.pathname = '/statements-archive';
    renderNav(nav);

    expect(screen.getAllByRole('link').filter((link) => link.hasAttribute('aria-current'))).toEqual([]);
  });
});

describe('SidebarNav (desktop)', () => {
  it('has no Projects or Tasks while both are parked', () => {
    renderNav(<SidebarNav />, { projects: false, tasks: false });

    expect(linkNames()).toEqual(['Dashboard', 'Statements', 'Finance', 'Goals', 'Settings']);
  });

  it('shows Projects and Tasks in their places with both flags on', () => {
    renderNav(<SidebarNav />, { projects: true, tasks: true });

    expect(linkNames()).toEqual(['Dashboard', 'Statements', 'Projects', 'Finance', 'Goals', 'Tasks', 'Settings']);
    expect(screen.getByRole('link', { name: 'Projects' })).toHaveAttribute('href', '/projects');
    expect(screen.getByRole('link', { name: 'Tasks' })).toHaveAttribute('href', '/tasks');
  });

  it('shows only Projects with only the projects flag on', () => {
    renderNav(<SidebarNav />, { projects: true, tasks: false });

    expect(linkNames()).toEqual(['Dashboard', 'Statements', 'Projects', 'Finance', 'Goals', 'Settings']);
  });

  it('shows only Tasks with only the tasks flag on', () => {
    renderNav(<SidebarNav />, { projects: false, tasks: true });

    expect(linkNames()).toEqual(['Dashboard', 'Statements', 'Finance', 'Goals', 'Tasks', 'Settings']);
  });

  it('treats the flags as off outside a FeaturesProvider', () => {
    renderNav(<SidebarNav />);

    expect(linkNames()).toEqual(['Dashboard', 'Statements', 'Finance', 'Goals', 'Settings']);
  });

  it('still adds Admin Area for admins, whatever the flags', () => {
    renderNav(<SidebarNav userRoles={['admin']} />, { projects: false, tasks: false });

    expect(linkNames()).toEqual(['Dashboard', 'Statements', 'Finance', 'Goals', 'Settings', 'Admin Area']);
  });
});

describe('MobileNav', () => {
  it('has no Projects or Tasks while both are parked', () => {
    renderNav(<MobileNav />, { projects: false, tasks: false });

    expect(linkNames()).toEqual(['Home', 'Statements', 'Finance', 'Goals', 'Settings']);
  });

  it('shows Projects and Tasks in their places with both flags on', () => {
    renderNav(<MobileNav />, { projects: true, tasks: true });

    expect(linkNames()).toEqual(['Home', 'Statements', 'Projects', 'Finance', 'Goals', 'Tasks', 'Settings']);
  });

  it('shows only the feature whose flag is on', () => {
    const { unmount } = renderNav(<MobileNav />, { projects: true, tasks: false });
    expect(linkNames()).toEqual(['Home', 'Statements', 'Projects', 'Finance', 'Goals', 'Settings']);
    unmount();

    renderNav(<MobileNav />, { projects: false, tasks: true });
    expect(linkNames()).toEqual(['Home', 'Statements', 'Finance', 'Goals', 'Tasks', 'Settings']);
  });

  it('treats the flags as off outside a FeaturesProvider', () => {
    renderNav(<MobileNav />);

    expect(linkNames()).toEqual(['Home', 'Statements', 'Finance', 'Goals', 'Settings']);
  });
});
