import { screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { renderWithProviders } from '@/test/render';
import { setTestSession, testSession } from '@/test/session';
import AdminLayout from './layout';

vi.mock('@/components/admin/admin-sidebar', () => ({ AdminSidebar: () => null }));

describe('(admin) layout', () => {
  it('shows the AI Assistant button to an admin', async () => {
    const session = testSession();
    setTestSession({ ...session, user: { ...session.user, roles: ['admin'] } });

    renderWithProviders(await AdminLayout({ children: <p>Admin page</p> }));

    expect(screen.getByRole('button', { name: 'Open AI Assistant' })).toBeInTheDocument();
  });
});
