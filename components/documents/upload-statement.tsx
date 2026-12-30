'use client';

import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useDropzone, type FileRejection } from 'react-dropzone';
import {
  ArrowRight,
  Banknote,
  FileText,
  Landmark,
  Loader2,
  Lock,
  Smartphone,
  UploadCloud,
  Users,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import type { VaultProfile } from '@/lib/api/service/vault-service';
import { uploadProblem } from '@/lib/api/upload-error';
import type { Schema } from '@/lib/api/types';
import { useUploadDocument } from '@/lib/query/use-documents';
import { useVaultProfiles } from '@/lib/query/use-vault';
import { cn } from '@/lib/utils';

type DeclaredType = NonNullable<Schema<'DocumentUploadRequest'>['declaredType']>;

const TYPES: { value: DeclaredType; label: string; icon: typeof Landmark }[] = [
  { value: 'FINTECH', label: 'Fintech', icon: Smartphone },
  { value: 'BANK', label: 'Bank', icon: Landmark },
  { value: 'SACCO', label: 'SACCO app', icon: Users },
  { value: 'LOAN', label: 'Loan app', icon: Banknote },
  { value: 'OTHER', label: 'Other document', icon: FileText },
];

/** The backend's limit (spring.servlet.multipart.max-file-size). */
const MAX_BYTES = 30 * 1024 * 1024;

const TOO_LARGE = 'This file is over 30MB. Choose a smaller PDF.';
const NOT_PDF = 'Choose a PDF file.';
const UNREADABLE = "This file can't be read. It may be damaged or locked in a way we don't support.";
const WRONG_PASSWORD = 'Incorrect password. Please try again.';
const WRONG_SAVED_PASSWORD = "That saved password didn't open this file. Pick another or type it.";
const UPLOAD_FAILED = 'Upload failed. Please try again.';
const DUPLICATE = "You've already uploaded this file.";
const ONE_FILE = 'Choose one PDF file.';
const NO_SAVED_PASSWORDS = "We couldn't load your saved passwords. You can still type the password.";

function fileSize(bytes: number) {
  return bytes < 1024 * 1024
    ? `${Math.max(1, Math.round(bytes / 1024))} KB`
    : `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function Steps({ step }: { step: 1 | 2 }) {
  return (
    <ol className="mt-3.5 flex flex-wrap gap-x-6 gap-y-2">
      {['File and type', 'Password', 'Reading, in the background'].map((label, index) => (
        <li
          key={label}
          aria-current={step === index + 1 ? 'step' : undefined}
          className={cn('flex items-center gap-2 text-[13px]', step === index + 1 ? 'font-bold' : 'font-medium')}
        >
          <span
            className={cn(
              'flex size-6 items-center justify-center rounded-full text-xs font-bold',
              step >= index + 1 ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground',
            )}
          >
            {index + 1}
          </span>
          {label}
        </li>
      ))}
    </ol>
  );
}

const optionClass = (selected: boolean) =>
  cn('rounded-[10px] border-2', selected ? 'border-primary bg-primary/10' : 'border-border bg-background');

export function UploadStatement() {
  const router = useRouter();
  const { mutate: upload, isPending, isSuccess } = useUploadDocument();
  const { data: keys = [], isError: keysFailed } = useVaultProfiles();
  const queryClient = useQueryClient();

  const [step, setStep] = useState<1 | 2>(1);
  const [file, setFile] = useState<File | null>(null);
  const [type, setType] = useState<DeclaredType | null>(null);
  const [mode, setMode] = useState<'saved' | 'typed'>('typed');
  const [keyId, setKeyId] = useState<string | null>(null);
  const [password, setPassword] = useState('');
  const [save, setSave] = useState(true);
  const [passwordName, setPasswordName] = useState('');
  const [error, setError] = useState<string | null>(null);
  // The server's reason for refusing a file as not financial; the user may send it regardless.
  const [refusal, setRefusal] = useState<string | null>(null);

  // Chosen on reaching step 2, so a list that arrives later doesn't take over from typing.
  const useSaved = mode === 'saved' && keys.length > 0;
  const selectedKey = keys.find((key) => key.id === keyId) ?? keys[0];
  const busy = isPending || isSuccess;

  const { getRootProps, getInputProps, isDragActive, open } = useDropzone({
    accept: { 'application/pdf': ['.pdf'] },
    multiple: false,
    maxSize: MAX_BYTES,
    noClick: true,
    noKeyboard: true,
    disabled: busy,
    onDrop: (accepted: File[], rejected: FileRejection[]) => {
      // A refused drop leaves the file already chosen in place.
      if (accepted.length > 0) {
        setFile(accepted[0]);
        setError(null);
        setRefusal(null);
        return;
      }
      const codes = rejected[0]?.errors.map((e) => e.code) ?? [];
      if (codes.includes('too-many-files')) setError(ONE_FILE);
      else setError(codes.includes('file-too-large') ? TOO_LARGE : NOT_PDF);
    },
  });

  const back = () => {
    setStep(1);
    setPassword('');
    setPasswordName('');
    setError(null);
    setRefusal(null);
  };

  const send = (uploadAnyway = false) => {
    if (!file || !type || busy) return;
    setError(null);
    setRefusal(null);
    const unlock =
      step === 1
        ? {}
        : useSaved
          ? { vaultProfileId: selectedKey.id }
          : {
              password,
              savePassword: save,
              // Left empty, the backend names the key itself.
              ...(save && passwordName.trim() && { passwordLabel: passwordName.trim() }),
            };

    upload(
      { file, declaredType: type, ...unlock, ...(uploadAnyway && { uploadAnyway }) },
      {
        onSuccess: () => router.push('/statements'),
        onError: (err) => {
          const problem = uploadProblem(err);
          if (problem === 'unreadable') {
            // No password will help: back to choosing a file.
            back();
            setFile(null);
            setError(UNREADABLE);
          } else if (problem === 'not-financial') {
            setRefusal((err as Error).message);
          } else if (problem === 'duplicate') {
            setError(DUPLICATE);
          } else if (problem === 'other') {
            setError(UPLOAD_FAILED);
          } else if (step === 1) {
            // Read from the cache: `keys` here is from the render that started the upload.
            const saved = queryClient.getQueryData<VaultProfile[]>(['vault-profiles']);
            setMode(saved?.length ? 'saved' : 'typed');
            setStep(2);
          } else {
            setError(useSaved ? WRONG_SAVED_PASSWORD : WRONG_PASSWORD);
          }
        },
      },
    );
  };

  const refused = refusal && (
    <div className="flex flex-wrap items-center justify-between gap-2.5">
      <p role="alert" className="text-sm text-destructive">
        {refusal}
      </p>
      <Button type="button" variant="outline" className="min-h-11" disabled={busy} onClick={() => send(true)}>
        Upload anyway
      </Button>
    </div>
  );

  return (
    <section className="mx-auto flex w-full max-w-[760px] flex-col gap-6 rounded-xl border bg-card p-5 shadow-xs sm:px-8 sm:py-7">
      <div>
        <h1 className="text-2xl font-bold">Upload a statement</h1>
        <Steps step={step} />
      </div>

      {step === 1 ? (
        <div className="flex flex-col gap-5">
          <div>
            <p className="mb-2.5 text-sm font-bold">Choose a file</p>
            <div
              {...getRootProps()}
              className={cn(
                'flex items-center gap-3 rounded-[10px] border border-dashed bg-background px-4 py-3.5 text-sm',
                isDragActive && 'border-primary bg-primary/5',
              )}
            >
              <input {...getInputProps({ 'aria-label': 'PDF file' })} />
              <UploadCloud aria-hidden="true" className="size-[22px] shrink-0 text-primary" />
              <span>
                Drop a PDF here, or{' '}
                <button type="button" onClick={open} className="min-h-9 font-semibold text-primary underline">
                  browse
                </button>
              </span>
            </div>
            {file && (
              <div className={cn('mt-2.5 flex items-center gap-2.5 px-3.5 py-2.5', optionClass(true))}>
                <FileText aria-hidden="true" className="size-5 shrink-0 text-muted-foreground" />
                <span className="min-w-0">
                  <span className="block text-[13px] font-semibold break-all">{file.name}</span>
                  <span className="block text-xs text-muted-foreground">{fileSize(file.size)}</span>
                </span>
              </div>
            )}
          </div>

          <div>
            <p className="mb-2.5 text-sm font-bold">What kind of document is it?</p>
            <div role="group" aria-label="Document type" className="grid grid-cols-2 gap-2 sm:grid-cols-5">
              {TYPES.map(({ value, label, icon: Icon }) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={type === value}
                  disabled={busy}
                  onClick={() => setType(value)}
                  className={cn(
                    'flex min-h-[84px] flex-col items-center justify-center gap-2 px-1.5 py-2.5 text-[13px]',
                    optionClass(type === value),
                    type === value ? 'font-bold' : 'font-medium',
                  )}
                >
                  <Icon aria-hidden="true" className="size-[22px] text-primary" />
                  {label}
                </button>
              ))}
            </div>
            {type && (
              <p className="mt-2.5 text-[13px]">
                {type === 'OTHER'
                  ? 'We won’t pull out transactions from this. The assistant reads it so it can answer questions about it.'
                  : 'We read the account name from the statement and file it there. If it’s an account you don’t have yet, we create it for you. You can rename it later.'}
              </p>
            )}
          </div>

          {refused}

          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}

          <div className="flex justify-end gap-2.5">
            <Button asChild variant="outline" className="min-h-11">
              <Link href="/statements">Cancel</Link>
            </Button>
            <Button className="min-h-11" disabled={!file || !type || busy} onClick={() => send()}>
              {type ? 'Upload' : 'Pick a type to continue'}
              {busy ? <Loader2 aria-hidden="true" className="animate-spin" /> : type && <ArrowRight aria-hidden="true" />}
            </Button>
          </div>
        </div>
      ) : (
        <form
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            send();
          }}
        >
          <p className="flex gap-3 rounded-[10px] border border-amber-200 bg-amber-50 px-4 py-3.5 text-sm dark:border-amber-900 dark:bg-amber-950/30">
            <Lock aria-hidden="true" className="size-5 shrink-0 text-amber-700 dark:text-amber-500" />
            <span>
              <strong className="break-all">{file?.name} is locked.</strong> Enter its password and we’ll read it.
            </span>
          </p>

          {keysFailed && keys.length === 0 && (
            <p role="status" className="text-[13px] text-muted-foreground">
              {NO_SAVED_PASSWORDS}
            </p>
          )}

          {keys.length > 0 && (
            <button
              type="button"
              aria-pressed={useSaved}
              onClick={() => {
                setMode('saved');
                setError(null);
              }}
              className={cn('px-4 py-3.5 text-left text-sm font-bold', optionClass(useSaved), 'bg-background')}
            >
              Use a saved password
            </button>
          )}
          {useSaved && (
            <div role="radiogroup" aria-label="Saved passwords" className="-mt-2 ml-4 flex flex-col gap-1.5">
              {keys.map((key) => (
                <label key={key.id} className="flex min-h-10 cursor-pointer items-center gap-2.5 text-sm">
                  <input
                    type="radio"
                    name="vaultkey"
                    className="size-[18px] accent-primary"
                    checked={selectedKey.id === key.id}
                    onChange={() => setKeyId(key.id)}
                  />
                  <Lock aria-hidden="true" className="size-3.5 text-muted-foreground" />
                  <strong className="font-semibold">{key.profileName}</strong>
                  <span className="text-muted-foreground">{key.addedAt && `saved ${key.addedAt}`}</span>
                </label>
              ))}
            </div>
          )}

          <button
            type="button"
            aria-pressed={!useSaved}
            onClick={() => {
              setMode('typed');
              setError(null);
            }}
            className={cn('px-4 py-3.5 text-left text-sm font-bold', optionClass(!useSaved), 'bg-background')}
          >
            Type a password
          </button>
          {!useSaved && (
            <div className="-mt-2 ml-4 flex flex-col gap-3">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="statement-password">Statement password</Label>
                <Input
                  id="statement-password"
                  type="password"
                  autoComplete="off"
                  className="h-11"
                  placeholder="Often your ID number or phone number"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                />
              </div>
              <label className="flex cursor-pointer items-start gap-2.5 text-sm">
                <input
                  type="checkbox"
                  className="mt-px size-[18px] accent-primary"
                  checked={save}
                  onChange={() => setSave(!save)}
                />
                <span>
                  <strong className="font-semibold">Save it to my vault</strong>
                  <br />
                  <span className="text-[13px] text-muted-foreground">
                    {save
                      ? 'We keep it in your vault and use it for next month’s statement.'
                      : 'Used once for this file, then forgotten.'}
                  </span>
                </span>
              </label>
              {save && (
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="password-name">Name for this password (optional)</Label>
                  <Input
                    id="password-name"
                    autoComplete="off"
                    className="h-11"
                    maxLength={200}
                    placeholder="e.g. Equity statements"
                    value={passwordName}
                    onChange={(event) => setPasswordName(event.target.value)}
                  />
                </div>
              )}
            </div>
          )}

          {refused}

          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}

          <div className="flex justify-between gap-2.5">
            <Button type="button" variant="outline" className="min-h-11" disabled={busy} onClick={back}>
              Back
            </Button>
            <Button type="submit" className="min-h-11" disabled={busy || (!useSaved && !password)}>
              {busy ? <Loader2 aria-hidden="true" className="animate-spin" /> : <Lock aria-hidden="true" />}
              Unlock and upload
            </Button>
          </div>
          <p className="text-[13px] text-muted-foreground">
            Next you’ll go back to Statements. We read the file in the background, which usually takes a few minutes.
          </p>
        </form>
      )}
    </section>
  );
}
