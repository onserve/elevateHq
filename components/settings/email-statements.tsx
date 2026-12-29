'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { AlertCircle, CircleCheck, Mail, Search } from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { LoadingState } from '@/components/shared/loading-state';
import { StatusPill, type StatusTone } from '@/components/shared/status-pill';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import {
  disconnectGoogle,
  getGoogleAuthorizeUrl,
  scanEmailSenders,
  updateEmailSender,
  type EmailSender,
  type SenderDocumentType,
} from '@/lib/api/service/integration-service';
import { createVaultProfile } from '@/lib/api/service/vault-service';
import { getErrorMessage } from '@/lib/hooks/use-api-error';
import {
  emailSendersKey,
  googleStatusKey,
  useEmailSenders,
  useGoogleStatus,
} from '@/lib/query/use-integration';
import { useVaultProfiles } from '@/lib/query/use-vault';

const NEW_KEY = 'new';
const NO_KEY = 'none';

/** What the user has chosen for a sender. `key` is a vault profile id, `none`, `new` or nothing yet. */
interface Choice {
  watched: boolean;
  type: SenderDocumentType | '';
  key: string;
  password: string;
}

const typeLabels: Record<SenderDocumentType, string> = {
  FINTECH: 'Fintech',
  BANK: 'Bank',
  SACCO: 'SACCO app',
  LOAN: 'Loan app',
  OTHER: 'Other document',
};

const selectClass =
  'h-10 w-full rounded-lg border border-input bg-background px-2 text-xs font-medium text-foreground';

const cardClass = 'rounded-xl border border-border bg-card shadow-sm';

function savedChoice(sender: EmailSender): Choice {
  // The backend keeps "no password" and "not chosen" alike, so a sender that is set up reads as
  // "no password".
  const setUp = sender.watched && sender.documentType && !sender.needsPassword;
  return {
    watched: sender.watched ?? false,
    type: sender.documentType ?? '',
    key: sender.credentialProfileId ?? (setUp ? NO_KEY : ''),
    password: '',
  };
}

function isComplete(choice: Choice) {
  return !!choice.type && !!choice.key && (choice.key !== NEW_KEY || !!choice.password);
}

function senderStatus(
  sender: EmailSender,
  choice: Choice,
  changed: boolean,
): [label: string, tone: StatusTone] {
  if (!choice.watched) {
    return sender.needsPassword
      ? ['Locked, waiting for set-up', 'warning']
      : ['Not watched', 'outline'];
  }
  if (!isComplete(choice)) return ['Pick a type and password', 'warning'];
  if (changed) return ['Starts at the next check', 'success'];
  if (sender.needsPassword) return ['Locked, waiting for a password', 'warning'];
  if (sender.lastDocumentAt) {
    const day = new Date(sender.lastDocumentAt).toLocaleDateString('en-GB', {
      day: 'numeric',
      month: 'short',
    });
    return [`Read ${day}`, 'success'];
  }
  return ['Starts at the next check', 'success'];
}

function timeAgo(iso: string) {
  const minutes = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60_000));
  const format = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });
  if (minutes < 60) return format.format(-minutes, 'minute');
  if (minutes < 60 * 24) return format.format(-Math.round(minutes / 60), 'hour');
  return format.format(-Math.round(minutes / (60 * 24)), 'day');
}

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`;

async function connect() {
  try {
    window.location.assign(await getGoogleAuthorizeUrl());
  } catch (error) {
    toast.error(getErrorMessage(error, 'Could not start the Gmail connection.'));
  }
}

export function EmailStatements() {
  const queryClient = useQueryClient();
  const status = useGoogleStatus();
  const saved = useEmailSenders();
  const vault = useVaultProfiles();

  const [choices, setChoices] = useState<Record<string, Choice>>({});
  const [scan, setScan] = useState<{ found: EmailSender[]; fresh: string[] } | null>(null);
  const [message, setMessage] = useState('');

  const searchParams = useSearchParams();
  useEffect(() => {
    if (searchParams.get('integration') !== 'gmail') return;
    if (searchParams.get('status') === 'success') toast.success('Gmail connected.');
    else toast.error(searchParams.get('message') || 'Could not connect Gmail.');
  }, [searchParams]);

  const disconnect = useMutation({
    mutationFn: () => disconnectGoogle(),
    onSuccess: () => {
      setMessage('');
      return queryClient.invalidateQueries({ queryKey: googleStatusKey });
    },
    onError: (error) => toast.error(getErrorMessage(error, 'Could not disconnect Gmail.')),
  });

  const scanMailbox = useMutation({
    mutationFn: () => scanEmailSenders(),
    onMutate: () => setMessage(''),
    onSuccess: async (found) => {
      const known = new Set((saved.data ?? []).map((sender) => sender.id));
      const fresh = found.flatMap((sender) => (known.has(sender.id) ? [] : [sender.id ?? '']));
      setScan({ found, fresh });
      await queryClient.invalidateQueries({ queryKey: emailSendersKey });
      setMessage(
        fresh.length
          ? `Scanned your inbox. ${plural(fresh.length, 'new sender')} found.`
          : 'Scanned your inbox. No new senders.',
      );
    },
    onError: (error) => {
      toast.error(getErrorMessage(error, 'Could not scan your inbox.'));
      // A scan is also how a withdrawn permission shows up.
      return queryClient.invalidateQueries({ queryKey: googleStatusKey });
    },
  });

  const senders = saved.data ?? [];
  const rows = senders.map((sender) => {
    const id = sender.id ?? '';
    const before = savedChoice(sender);
    const choice = choices[id] ?? before;
    const changed =
      choice.watched !== before.watched || choice.type !== before.type || choice.key !== before.key;
    const pdfCount = scan?.found.find((found) => found.id === id)?.pdfCount;
    return { id, sender, choice, changed, pdfCount, isNew: scan?.fresh.includes(id) ?? false };
  });

  const change = (id: string, current: Choice, patch: Partial<Choice>) => {
    setMessage('');
    setChoices((all) => ({ ...all, [id]: { ...current, ...patch } }));
  };

  const save = useMutation({
    mutationFn: async () => {
      for (const { id, sender, choice, changed } of rows) {
        // A watched sender waits until it has both a type and a password.
        if (!changed || (choice.watched && !isComplete(choice))) continue;
        let key = choice.key;
        if (key === NEW_KEY && choice.password) {
          const profile = await createVaultProfile({
            profileName: sender.displayName || sender.email || 'Statement password',
            password: choice.password,
          });
          key = profile.id;
          // Kept at once, so that trying again doesn't save the password twice.
          setChoices((all) => ({ ...all, [id]: { ...choice, key, password: '' } }));
        }
        await updateEmailSender(id, {
          watched: choice.watched,
          documentType: choice.type || undefined,
          credentialProfileId:
            key === NEW_KEY ? sender.credentialProfileId : key === NO_KEY || !key ? undefined : key,
        });
      }
    },
    onSuccess: async () => {
      const waiting = rows.filter((row) => row.choice.watched && !isComplete(row.choice));
      const watched = rows.filter((row) => row.choice.watched).length - waiting.length;
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: emailSendersKey }),
        queryClient.invalidateQueries({ queryKey: ['vault-profiles'] }),
      ]);
      // Rows still waiting keep what was chosen; the rest show what is now saved.
      setChoices((all) =>
        Object.fromEntries(waiting.flatMap(({ id }) => (all[id] ? [[id, all[id]]] : []))),
      );
      setMessage(
        `Saved. ${plural(watched, 'sender')} watched. Next check within 6 hours.` +
          (waiting.length
            ? ` Pick a type and password for ${plural(waiting.length, 'more sender')} to watch.`
            : ''),
      );
    },
    onError: async (error) => {
      toast.error(getErrorMessage(error, 'Could not save your senders.'));
      await queryClient.invalidateQueries({ queryKey: emailSendersKey });
    },
  });

  if (status.isPending || saved.isPending) return <LoadingState />;

  if (status.isError || saved.isError) {
    return (
      <div role="alert" className={`${cardClass} flex flex-wrap items-center gap-4 p-5`}>
        <p className="flex-1 text-sm">Couldn&rsquo;t load your email settings.</p>
        <Button
          variant="outline"
          onClick={() => {
            status.refetch();
            saved.refetch();
          }}
        >
          Try again
        </Button>
      </div>
    );
  }

  const { status: state, email, lastCheckedAt } = status.data;
  const connected = state === 'ACTIVE';
  // After disconnecting, the backend reports DISCONNECTED but keeps the senders.
  const wasConnected = !connected && (state !== 'DISCONNECTED' || senders.length > 0);
  const watched = rows.filter((row) => row.choice.watched).length;

  return (
    <div className="space-y-6">
      {connected && (
        <section aria-label="Gmail connection" className={`${cardClass} px-5 py-4`}>
          <div className="flex flex-wrap items-center gap-4">
            <Mail aria-hidden="true" className="size-[18px] text-[#005d2d] dark:text-[#a9d5bd]" />
            <div className="flex-[1_1_300px]">
              <p className="text-[15px] font-bold">{email ? `Gmail · ${email}` : 'Gmail'}</p>
              <p className="flex items-center gap-1.5 text-[13px]">
                <span aria-hidden="true" className="size-2 rounded-full bg-emerald-500" />
                Connected
                {lastCheckedAt ? ` · last checked ${timeAgo(lastCheckedAt)}` : ' · not checked yet'}
              </p>
            </div>
            <Button
              variant="outline"
              disabled={disconnect.isPending}
              onClick={() => disconnect.mutate()}
            >
              Disconnect
            </Button>
          </div>
        </section>
      )}

      {wasConnected && (
        <div className="flex flex-wrap items-center gap-4 rounded-xl border border-amber-200 bg-amber-50 px-5 py-4 dark:border-amber-900 dark:bg-amber-950/40">
          <AlertCircle aria-hidden="true" className="size-[18px] text-amber-700" />
          <div className="flex-[1_1_300px]">
            <p className="text-[15px] font-bold">Gmail is disconnected</p>
            <p className="text-[13px]">
              New statements aren&rsquo;t being read. Your senders and passwords are kept, so
              reconnecting picks up where it stopped.
            </p>
          </div>
          <Button onClick={connect}>
            <Mail aria-hidden="true" />
            Reconnect Gmail
          </Button>
        </div>
      )}

      {!connected && !wasConnected && (
        <div className={`${cardClass} flex flex-wrap items-center gap-4 px-5 py-4`}>
          <Mail aria-hidden="true" className="size-[18px]" />
          <div className="flex-[1_1_300px]">
            <p className="text-[15px] font-bold">Gmail is not connected</p>
            <p className="text-[13px] text-muted-foreground">
              Connect it, then pick the senders whose statements we read.
            </p>
          </div>
          <Button onClick={connect}>Connect Gmail</Button>
        </div>
      )}

      {(connected || senders.length > 0) && (
        <section aria-labelledby="senders-heading" className={`${cardClass} overflow-hidden`}>
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-4">
            <div>
              <h2 id="senders-heading" className="text-[17px] font-bold">
                Senders we found
              </h2>
              <p className="text-[13px] text-muted-foreground">
                {scan
                  ? `${plural(scan.found.length, 'sender')} sent PDFs in the last 12 months`
                  : plural(senders.length, 'sender')}
                {` · ${watched} of ${senders.length} watched`}
              </p>
            </div>
            <Button
              variant="outline"
              disabled={!connected || scanMailbox.isPending}
              onClick={() => scanMailbox.mutate()}
            >
              <Search aria-hidden="true" />
              {scanMailbox.isPending ? 'Scanning…' : senders.length ? 'Scan again' : 'Scan inbox'}
            </Button>
          </div>

          {senders.length === 0 ? (
            <p className="px-5 py-8 text-center text-sm text-muted-foreground">
              No senders yet. Scan your inbox to find who sends you PDFs.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[900px] text-sm">
                <thead className="bg-muted text-left text-xs uppercase tracking-wider text-muted-foreground">
                  <tr>
                    {[
                      ['Watch', 'w-[9%]'],
                      ['Sender', 'w-[29%]'],
                      ['Type', 'w-[19%]'],
                      ['Password', 'w-[24%]'],
                      ['Status', 'w-[19%]'],
                    ].map(([title, width]) => (
                      <th key={title} scope="col" className={`${width} px-3 py-3 font-bold`}>
                        {title}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.map(({ id, sender, choice, changed, pdfCount, isNew }) => {
                    const name = sender.displayName || sender.email || 'Unknown sender';
                    const [label, tone] = senderStatus(sender, choice, changed);
                    return (
                      <tr key={id} className="border-t border-border">
                        <td className="px-3 py-2.5">
                          <Checkbox
                            aria-label={`Watch ${name}`}
                            checked={choice.watched}
                            onCheckedChange={(on) => change(id, choice, { watched: on === true })}
                          />
                        </td>
                        <th scope="row" className="px-3 py-2.5 text-left font-normal">
                          <span className="flex items-center gap-2 font-semibold">
                            {name}
                            {isNew && <StatusPill tone="info">NEW</StatusPill>}
                          </span>
                          <span className="block text-xs text-muted-foreground">
                            {sender.email}
                            {pdfCount ? ` · ${plural(pdfCount, 'PDF')}` : ''}
                          </span>
                        </th>
                        <td className="px-3 py-2.5">
                          <select
                            aria-label={`Type for ${name}`}
                            className={selectClass}
                            value={choice.type}
                            onChange={(event) =>
                              change(id, choice, { type: event.target.value as Choice['type'] })
                            }
                          >
                            <option value="">Choose a type</option>
                            {Object.entries(typeLabels).map(([value, text]) => (
                              <option key={value} value={value}>
                                {text}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="px-3 py-2.5">
                          <select
                            aria-label={`Password for ${name}`}
                            className={selectClass}
                            value={choice.key}
                            onChange={(event) =>
                              change(id, choice, { key: event.target.value, password: '' })
                            }
                          >
                            <option value="">Choose a password</option>
                            {(vault.data ?? []).map((profile) => (
                              <option key={profile.id} value={profile.id}>
                                {profile.profileName}
                              </option>
                            ))}
                            <option value={NO_KEY}>No password</option>
                            <option value={NEW_KEY}>New password…</option>
                          </select>
                          {choice.key === NEW_KEY && (
                            <div className="mt-2 space-y-1">
                              <Input
                                type="password"
                                autoComplete="off"
                                aria-label={`New password for ${name}`}
                                placeholder="Statement password"
                                value={choice.password}
                                onChange={(event) =>
                                  change(id, choice, { password: event.target.value })
                                }
                              />
                              <p className="text-xs">
                                Saved to your vault: the check runs without you.
                              </p>
                            </div>
                          )}
                        </td>
                        <td className="px-3 py-2.5">
                          <StatusPill tone={tone}>{label}</StatusPill>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-5 py-4">
            <label className="inline-flex items-center gap-2.5 text-sm text-muted-foreground">
              <Checkbox disabled />
              Email me when a new statement is read
              <StatusPill>LATER</StatusPill>
            </label>
            <Button
              disabled={save.isPending || !rows.some((row) => row.changed)}
              onClick={() => save.mutate()}
            >
              {save.isPending ? 'Saving…' : 'Save changes'}
            </Button>
          </div>
        </section>
      )}

      <p
        role="status"
        className="flex items-center gap-2 text-sm font-medium text-emerald-700 empty:hidden dark:text-emerald-400"
      >
        {message && (
          <>
            <CircleCheck aria-hidden="true" className="size-4" />
            {message}
          </>
        )}
      </p>
    </div>
  );
}
