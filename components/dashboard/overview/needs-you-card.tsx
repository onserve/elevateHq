import { ChevronRight, CircleHelp, Lock, Mail, Pencil } from 'lucide-react';
import { unstable_rethrow } from 'next/navigation';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { getNeedsYou, type NeedsYouItem } from '@/lib/api/service/overview-service';

async function load() {
  try {
    return await getNeedsYou();
  } catch (error) {
    unstable_rethrow(error);
    return null;
  }
}

/** What one row says, and the page where the item is dealt with. */
function row(item: NeedsYouItem): { key: string; href: string; icon: typeof Lock; text: ReactNode } | null {
  const { question, lockedStatement: locked, newAccount: account, senderToWatch: sender } = item;
  if (question) {
    return {
      key: question.id,
      href: `/statements/${question.statementId}?line=${question.lineId}`,
      icon: CircleHelp,
      text: question.prompt,
    };
  }
  if (locked) {
    return {
      key: locked.statementId,
      // The Statements page unlocks it, and links to the sender's set-up when it came by email.
      href: '/statements',
      icon: Lock,
      text: locked.sender ? (
        <>
          A <strong>locked statement</strong> arrived from {locked.sender.name}
        </>
      ) : (
        <>
          <strong>{locked.filename}</strong> is locked
        </>
      ),
    };
  }
  if (account) {
    const from = { UPLOAD: 'your upload', GMAIL: 'your email' }[account.createdFrom as string] ?? 'a statement';
    return {
      key: account.accountId,
      href: `/statements/accounts/${account.accountId}?rename=1`,
      icon: Pencil,
      text: (
        <>
          We created <strong>{account.displayName}</strong> from {from}. Check its name
        </>
      ),
    };
  }
  if (sender) {
    return {
      key: sender.senderId,
      href: '/settings/email',
      icon: Mail,
      text: (
        <>
          <strong>{sender.name}</strong> statements found in your inbox. Watch this sender?
        </>
      ),
    };
  }
  return null;
}

export async function NeedsYouCard() {
  const data = await load();
  const rows = data?.items.flatMap((item) => row(item) ?? []) ?? [];
  const more = data ? data.total - rows.length : 0;

  return (
    <section aria-labelledby="needs-you" className="rounded-xl border bg-card px-6 py-5 shadow-sm">
      <h2 id="needs-you" className="text-[17px] font-bold">
        Needs you
      </h2>
      {!data ? (
        <p className="mt-2 text-sm text-muted-foreground">Couldn’t load this list. Reload the page to try again.</p>
      ) : !rows.length ? (
        <p className="mt-2 text-sm text-muted-foreground">Nothing needs you right now.</p>
      ) : (
        <ul className="mt-2">
          {rows.map(({ key, href, icon: Icon, text }) => (
            <li key={key} className="border-t">
              <Link href={href} className="-mx-2 flex min-h-11 items-center gap-3 rounded-lg px-2 py-3 text-sm hover:bg-muted">
                <span className="flex-none rounded-lg bg-amber-100 p-1.5 text-amber-700 dark:bg-amber-950 dark:text-amber-300">
                  <Icon aria-hidden="true" className="size-4" />
                </span>
                <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{text}</span>
                <ChevronRight aria-hidden="true" className="size-4 flex-none text-muted-foreground" />
              </Link>
            </li>
          ))}
        </ul>
      )}
      {more > 0 && <p className="border-t pt-3 text-[13px] text-muted-foreground">And {more} more.</p>}
    </section>
  );
}
