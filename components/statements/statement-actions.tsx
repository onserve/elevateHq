'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import type { ActionResult, Statement } from '@/lib/api/service/account-service';
import { useDeleteDocument, useReprocessDocument, useUnlockDocument } from '@/lib/query/use-accounts';
import { useVaultProfiles } from '@/lib/query/use-vault';

function toastRefusal(fallback: string) {
  return {
    onSuccess: (result: ActionResult) => {
      if (!result.ok) toast.error(result.message);
    },
    onError: () => {
      toast.error(fallback);
    },
  };
}

/** For a statement that was not read: try it again, or delete it. */
export function FailedStatementActions({ statement }: { statement: Statement }) {
  const reprocess = useReprocessDocument();
  const remove = useDeleteDocument();
  const busy = reprocess.isPending || remove.isPending;
  const id = statement.id;
  if (!id) return null;

  return (
    <span className="flex items-center gap-1">
      <Button
        variant="ghost"
        size="sm"
        disabled={busy}
        onClick={() => reprocess.mutate(id, toastRefusal('The statement could not be read again.'))}
      >
        Try again
      </Button>
      <AlertDialog>
        <AlertDialogTrigger asChild>
          <Button variant="ghost" size="sm" disabled={busy}>
            Delete
          </Button>
        </AlertDialogTrigger>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete {statement.filename}?</AlertDialogTitle>
            <AlertDialogDescription>The file is removed for good.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => remove.mutate(id, toastRefusal('The statement could not be deleted.'))}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </span>
  );
}

/** Opens a locked statement with a typed or saved password. The typed one is not saved. */
export function UnlockStatement({
  statement,
  onRefused,
}: {
  statement: Statement;
  onRefused: (message: string) => void;
}) {
  const [open, setOpen] = useState(false);

  if (!open) {
    return (
      <Button variant="outline" onClick={() => setOpen(true)}>
        Unlock this once
      </Button>
    );
  }
  return <UnlockForm statement={statement} onRefused={onRefused} onClose={() => setOpen(false)} />;
}

function UnlockForm({
  statement,
  onRefused,
  onClose,
}: {
  statement: Statement;
  onRefused: (message: string) => void;
  onClose: () => void;
}) {
  const { data: keys = [] } = useVaultProfiles();
  const { mutateAsync, isPending } = useUnlockDocument();
  const [password, setPassword] = useState('');
  const [keyId, setKeyId] = useState('');
  const [error, setError] = useState<string | null>(null);
  const inputId = `unlock-${statement.id}`;

  const unlock = async () => {
    if (!statement.id || (!keyId && !password)) return;
    setError(null);
    try {
      // Awaited, not a callback: a refused file is deleted and this form unmounts with the refresh.
      const result = await mutateAsync({
        id: statement.id,
        ...(keyId ? { vaultProfileId: keyId } : { password, savePassword: false }),
      });
      if (result.ok) return;
      if (result.code === 'NOT_FINANCIAL') onRefused(result.message);
      else if (result.code === 'PDF_PASSWORD_INCORRECT') {
        setError(keyId ? 'That saved password didn’t open this file.' : 'Incorrect password. Please try again.');
      } else setError(result.message);
    } catch {
      setError('The file could not be unlocked.');
    }
  };

  return (
    <form
      className="flex w-full flex-wrap items-end gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        void unlock();
      }}
    >
      {keys.length > 0 && (
        <div className="flex flex-col gap-1">
          <Label htmlFor={`${inputId}-key`}>Saved password</Label>
          <select
            id={`${inputId}-key`}
            className="h-9 rounded-md border bg-background px-2 text-sm"
            value={keyId}
            onChange={(event) => setKeyId(event.target.value)}
          >
            <option value="">Type it instead</option>
            {keys.map((key) => (
              <option key={key.id} value={key.id}>
                {key.profileName}
              </option>
            ))}
          </select>
        </div>
      )}
      {!keyId && (
        <div className="flex flex-col gap-1">
          <Label htmlFor={inputId}>PDF password</Label>
          <Input
            id={inputId}
            type="password"
            autoComplete="off"
            autoFocus
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
        </div>
      )}
      <Button type="submit" disabled={isPending || (!keyId && !password)}>
        Unlock
      </Button>
      <Button type="button" variant="outline" disabled={isPending} onClick={onClose}>
        Cancel
      </Button>
      {error && (
        <p role="alert" className="w-full text-sm text-red-700 dark:text-red-300">
          {error}
        </p>
      )}
    </form>
  );
}
