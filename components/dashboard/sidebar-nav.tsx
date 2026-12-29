// components/dashboard/sidebar-nav.tsx
'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  LayoutDashboard,
  Briefcase,
  Target,
  Wallet,
  CheckSquare,
  File,
  User,
  Settings,
  Shield,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useFeatures } from '@/components/providers/features-provider';
import type { FeatureName } from '@/lib/features';

/**
 * Navigation items configuration
 *
 * This could be moved to a config file if you want to
 * manage permissions, hide/show based on roles, etc.
 */
const navigation: {
  id: string;
  name: string;
  icon: React.ElementType;
  href: string;
  /** Shown only while this feature flag is on (parked features). */
  feature?: FeatureName;
}[] = [
  {
    id: 'dashboard',
    name: 'Dashboard',
    icon: LayoutDashboard,
    href: '/dashboard',
  },
  {
    id: 'document',
    name: 'Statements',
    icon: File,
    href: '/statements',
  },
  {
    id: 'projects',
    name: 'Projects',
    icon: Briefcase,
    href: '/projects',
    feature: 'projects',
  },
  {
    id: 'finance',
    name: 'Finance',
    icon: Wallet,
    href: '/finance',
  },
  {
    id: 'goals',
    name: 'Goals',
    icon: Target,
    href: '/goals',
  },
  {
    id: 'tasks',
    name: 'Tasks',
    icon: CheckSquare,
    href: '/tasks',
    feature: 'tasks',
  },
  {
    id: 'settings',
    name: 'Settings',
    icon: Settings,
    href: '/settings',
  },
  {
    id: 'admin',
    name: 'Admin Area',
    icon: Shield,
    href: '/admin',
  },
];

/**
 * SidebarNav - Client Component for interactive navigation
 *
 * Why is this a Client Component?
 * - Uses usePathname() hook (only available in Client Components)
 * - Needs to know current route to highlight active link
 *
 * How it works:
 * 1. usePathname() returns current path (e.g., "/dashboard/projects")
 * 2. Compare with each nav item's href
 * 3. Apply active styles to matching item
 * 4. On click, Next.js does client-side navigation (fast!)
 *
 * Performance notes:
 * - Only this component hydrates (not the parent sidebar)
 * - Navigation is static data (no API calls)
 * - Client-side routing = instant navigation
 */
export function SidebarNav({ userRoles = [] }: { userRoles?: string[] }) {
  // Get current pathname - this hook requires "use client"
  const pathname = usePathname();
  const features = useFeatures();

  const isAdmin = userRoles.some(role => ['admin', 'super-admin'].includes(role));
  
  const filteredNavigation = navigation.filter(item => {
    if (item.id === 'admin') return isAdmin;
    if (item.feature) return features[item.feature];
    return true;
  });

  return (
    <nav className="flex-1 overflow-y-auto p-4 space-y-2">
      {filteredNavigation.map((item) => {
        const Icon = item.icon;

        // Check if this nav item is currently active
        // Nested routes (/statements/[id]) keep their section highlighted.
        const isActive = pathname === item.href || pathname.startsWith(`${item.href}/`);

        return (
          <Link
            key={item.id}
            href={item.href}
            aria-current={isActive ? 'page' : undefined}
            className={cn(
              // Base styles - always applied
              'flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-colors',

              // Conditional styles based on active state
              isActive
                ? 'bg-sidebar-accent text-sidebar-accent-foreground'
                : 'text-sidebar-foreground hover:bg-sidebar-accent/50',
            )}
          >
            <Icon className="h-5 w-5" />
            {item.name}
          </Link>
        );
      })}
    </nav>
  );
}
