import { Plus, Trash2 } from 'lucide-react';
import { useId, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { copyContribution, MONTHS, type ContributionForm, type GroupForm, type PaidTo, type Role } from './group-model';

export const selectClass = 'h-10 w-full rounded-md border border-input bg-background px-2.5 text-sm';

const REF: Partial<Record<PaidTo, { label: string; placeholder: string }>> = {
  GROUP_PAYBILL: { label: 'Pay bill and account (optional)', placeholder: 'e.g. 522533 ODOCKS' },
  GROUP_BANK: { label: 'Account number (optional)', placeholder: 'With the pay bill first, if you know it' },
  ANOTHER_MEMBER: { label: 'Their name (optional)', placeholder: 'As statements print it' },
};

export function Field({ label, children, className = '' }: { label: string; children: ReactNode; className?: string }) {
  return (
    <label className={`block min-w-0 ${className}`}>
      <span className="mb-1.5 block text-[13px] font-semibold">{label}</span>
      {children}
    </label>
  );
}

export function Segments<T extends string>({
  label,
  value,
  options,
  onPick,
}: {
  label: string;
  value: T;
  options: [T, string][];
  onPick: (value: T) => void;
}) {
  const id = useId();
  return (
    <div className="min-w-0">
      <p id={id} className="mb-1.5 text-[13px] font-semibold">
        {label}
      </p>
      <div role="group" aria-labelledby={id} className="flex flex-wrap gap-0.5 rounded-lg bg-muted p-1">
        {options.map(([option, text]) => (
          <button
            key={option}
            type="button"
            aria-pressed={value === option}
            onClick={() => onPick(option)}
            className={`min-h-9 flex-auto rounded-md px-3 text-sm font-medium ${
              value === option ? 'bg-background shadow-sm' : 'text-muted-foreground'
            }`}
          >
            {text}
          </button>
        ))}
      </div>
    </div>
  );
}

export function Check({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex min-h-8 cursor-pointer items-center gap-2.5 text-sm font-semibold">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="size-[18px] accent-foreground"
      />
      {label}
    </label>
  );
}

export function GroupFormFields({
  form,
  accounts,
  onChange,
}: {
  form: GroupForm;
  accounts: { id: string; name: string }[];
  onChange: (form: GroupForm) => void;
}) {
  const set = (patch: Partial<GroupForm>) => onChange({ ...form, ...patch });
  const setContribution = (key: string, patch: Partial<ContributionForm>) =>
    set({ contributions: form.contributions.map((c) => (c.key === key ? { ...c, ...patch } : c)) });
  const ref = REF[form.paidTo];

  return (
    <>
      <Field label="Name">
        <Input value={form.name} maxLength={100} onChange={(e) => set({ name: e.target.value })} />
      </Field>
      <Segments<Role>
        label="You are"
        value={form.role}
        options={[
          ['MEMBER', 'A member'],
          ['TREASURER', 'The treasurer: members pay me'],
        ]}
        onPick={(role) => set({ role, ...(role === 'TREASURER' && { paidTo: 'MY_MPESA' }) })}
      />
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Members pay into">
          <select
            className={selectClass}
            value={form.paidTo}
            // What was typed for one kind of place means nothing for another.
            onChange={(e) => set({ paidTo: e.target.value as PaidTo, paidToRef: '' })}
          >
            <option value="MY_MPESA">My M-Pesa (I collect it)</option>
            <option value="GROUP_PAYBILL">The group’s paybill</option>
            <option value="GROUP_BANK">The group’s bank account</option>
            <option value="ANOTHER_MEMBER">Another member’s M-Pesa</option>
          </select>
        </Field>
        <Field label="The money is kept in">
          <select
            className={selectClass}
            value={form.keptInAccountId}
            onChange={(e) => set({ keptInAccountId: e.target.value })}
          >
            <option value="">Not in one of my accounts</option>
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
        </Field>
        {ref && (
          <Field label={ref.label} className="sm:col-span-2">
            <Input
              value={form.paidToRef}
              maxLength={100}
              placeholder={ref.placeholder}
              onChange={(e) => set({ paidToRef: e.target.value })}
            />
          </Field>
        )}
      </div>

      {form.contributions.map((c, i) => {
        const many = form.contributions.length > 1;
        const update = (patch: Partial<ContributionForm>) => setContribution(c.key, patch);
        return (
          <fieldset key={c.key} className="flex min-w-0 flex-col gap-3.5 rounded-[10px] border bg-background p-4">
            <legend className="px-1.5 text-[13px] font-bold">
              {many ? `Contribution ${i + 1}` : 'Contribution'}
            </legend>
            <div className="grid gap-3 sm:grid-cols-3">
              <Field label="Amount each (KES)">
                <Input inputMode="numeric" value={c.amount} onChange={(e) => update({ amount: e.target.value })} />
              </Field>
              <Field label="Members">
                <Input inputMode="numeric" value={c.members} onChange={(e) => update({ members: e.target.value })} />
              </Field>
              <Field label="Started">
                <Input type="date" value={c.startDate} onChange={(e) => update({ startDate: e.target.value })} />
              </Field>
            </div>
            <Segments
              label="How often"
              value={c.frequency}
              options={[
                ['DAILY', 'Daily'],
                ['WEEKLY', 'Weekly'],
                ['MONTHLY', 'Monthly'],
                ['QUARTERLY', 'Quarterly'],
              ]}
              onPick={(frequency) => update({ frequency })}
            />
            <Segments
              label="What happens to the money"
              value={c.style}
              options={[
                ['ROTATING', 'One member takes it each time'],
                ['POT', 'Kept in a pot, shared out later'],
              ]}
              onPick={(style) => update({ style })}
            />
            {c.style === 'ROTATING' ? (
              <Field label="Your number in the order" className="max-w-52">
                <Input inputMode="numeric" value={c.myTurn} onChange={(e) => update({ myTurn: e.target.value })} />
              </Field>
            ) : (
              <Field label="Shared out in (optional)" className="max-w-64">
                <Input type="date" value={c.shareOutDate} onChange={(e) => update({ shareOutDate: e.target.value })} />
              </Field>
            )}
            {many && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="self-start"
                aria-label={`Remove contribution ${i + 1}`}
                onClick={() => set({ contributions: form.contributions.filter((x) => x.key !== c.key) })}
              >
                <Trash2 aria-hidden="true" />
                Remove
              </Button>
            )}
          </fieldset>
        );
      })}
      {form.contributions.length < 10 && (
        <Button
          type="button"
          variant="outline"
          className="self-start"
          onClick={() => set({ contributions: [...form.contributions, copyContribution(form.contributions.at(-1))] })}
        >
          <Plus aria-hidden="true" />
          Add another contribution
        </Button>
      )}

      <div className="flex flex-col gap-3 border-t pt-4">
        <Check label="Members can borrow from the group" checked={form.lends} onChange={(lends) => set({ lends })} />
        {form.lends && (
          <Field label="Interest (%)" className="ml-7 max-w-32">
            <Input inputMode="decimal" value={form.lendingRate} onChange={(e) => set({ lendingRate: e.target.value })} />
          </Field>
        )}
        <Check
          label="The group pays dividends"
          checked={form.hasDividends}
          onChange={(hasDividends) => set({ hasDividends })}
        />
        {form.hasDividends && (
          <Field label="Paid in" className="ml-7 max-w-52">
            <select
              className={selectClass}
              value={form.dividendMonth}
              onChange={(e) => set({ dividendMonth: e.target.value })}
            >
              {MONTHS.map((month, i) => (
                <option key={month} value={String(i + 1)}>
                  {month}
                </option>
              ))}
            </select>
          </Field>
        )}
      </div>
    </>
  );
}
