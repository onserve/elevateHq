import { ChevronRight, Mail } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { VaultCard } from '@/components/settings/vault-card';
import { PageHeader } from '@/components/shared/page-header';

export const metadata: Metadata = {
  title: 'Settings',
  description: 'Your email connection and statement passwords.',
};

export default function SettingsPage() {
  return (
    <div className="mx-auto min-h-full max-w-[1180px] space-y-6 p-4 md:p-8">
      <PageHeader title="Settings" subtitle="Your email connection and statement passwords." />
      <Link
        href="/settings/email"
        className="flex items-center gap-4 rounded-xl border border-border bg-card p-4 hover:bg-muted"
      >
        <Mail aria-hidden="true" className="size-5" />
        <span className="flex-1">
          <span className="block font-bold text-foreground">Statements by email</span>
          <span className="block text-sm text-muted-foreground">
            Connect Gmail and pick the senders whose statements we read.
          </span>
        </span>
        <ChevronRight aria-hidden="true" className="size-4 text-muted-foreground" />
      </Link>
      <VaultCard />
    </div>
  );
}
