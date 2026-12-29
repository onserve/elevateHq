// components/dashboard/mobile-nav.tsx
'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { LayoutDashboard, CheckSquare, File, Settings, Briefcase, Wallet, Target } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useFeatures } from '@/components/providers/features-provider';
import type { FeatureName } from '@/lib/features';

/**
 * Mobile navigation items, in the sidebar's order.
 * Five with the parked features off.
 */
const mobileNav: {
  id: string;
  name: string;
  icon: React.ElementType;
  href: string;
  /** Shown only while this feature flag is on (parked features). */
  feature?: FeatureName;
}[] = [
  {
    id: 'dashboard',
    name: 'Home',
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
];

/**
 * MobileNav - Bottom navigation bar for mobile devices
 *
 * Why Client Component?
 * - Uses usePathname() to highlight active link
 * - Only visible on mobile (< lg breakpoint)
 *
 * Design decisions:
 * - Five items while the parked features are off (mobile screen space is limited)
 * - Fixed at bottom of screen
 * - Always visible (doesn't collapse)
 * - High z-index to stay on top of content
 *
 * Responsive behavior:
 * - Mobile: Visible at bottom
 * - Desktop (lg+): Hidden (desktop sidebar is shown instead)
 */
export function MobileNav() {
  const pathname = usePathname();
  const features = useFeatures();
  const items = mobileNav.filter((item) => !item.feature || features[item.feature]);

  return (
    <>
      {/* Bottom Navigation Bar */}
      <nav className="lg:hidden fixed bottom-0 left-0 right-0 bg-card border-t border-border z-50">
        <div className="flex justify-around items-center h-16">
          {items.map((item) => {
            const Icon = item.icon;
            // Nested routes (/statements/[id]) keep their section highlighted.
            const isActive = pathname === item.href || pathname.startsWith(`${item.href}/`);

            return (
              <Link
                key={item.id}
                href={item.href}
                aria-current={isActive ? 'page' : undefined}
                className={cn(
                  'flex flex-col items-center justify-center flex-1 h-full gap-1 transition-colors',
                  isActive ? 'text-accent' : 'text-muted-foreground hover:text-foreground',
                )}
              >
                <Icon className="h-5 w-5" />
                <span className="text-xs font-medium">{item.name}</span>
              </Link>
            );
          })}
        </div>
      </nav>

      {/* Spacer to prevent content from being hidden behind nav */}
      <div className="lg:hidden h-16" />
    </>
  );
}
