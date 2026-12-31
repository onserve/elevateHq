import { Check, Field, Segments, selectClass } from '@/components/finance/groups/group-form';
import { Input } from '@/components/ui/input';
import { LENDERS, type LenderType, type LoanForm } from './loan-model';

type Option = { id: string; name: string };

export function LoanFormFields({
  form,
  accounts,
  groups,
  onChange,
}: {
  form: LoanForm;
  accounts: Option[];
  groups: Option[];
  onChange: (form: LoanForm) => void;
}) {
  const set = (patch: Partial<LoanForm>) => onChange({ ...form, ...patch });
  const typed = (key: keyof LoanForm) => (e: { target: { value: string } }) => set({ [key]: e.target.value });

  return (
    <>
      <Field label="Name">
        <Input value={form.name} maxLength={100} placeholder="e.g. SHOFCO loan" onChange={typed('name')} />
      </Field>
      <Segments<LenderType> label="Who lent it" value={form.lenderType} options={LENDERS} onPick={(lenderType) => set({ lenderType })} />
      {form.lenderType === 'GROUP' ? (
        <Field label="Group">
          <select className={selectClass} value={form.groupId} onChange={typed('groupId')}>
            <option value="">Choose a group</option>
            {groups.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name}
              </option>
            ))}
          </select>
        </Field>
      ) : (
        <Field label="Your account with the lender (optional)">
          <select className={selectClass} value={form.accountId} onChange={typed('accountId')}>
            <option value="">No account</option>
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
        </Field>
      )}
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Amount borrowed (KES)">
          <Input inputMode="decimal" value={form.principal} onChange={typed('principal')} />
        </Field>
        <Field label="Paid out on">
          <Input type="date" value={form.disbursedOn} onChange={typed('disbursedOn')} />
        </Field>
        <Field label="Due in full by">
          <Input type="date" value={form.dueOn} onChange={typed('dueOn')} />
        </Field>
        <Field label="Number of payments">
          <Input inputMode="numeric" value={form.instalments} placeholder="1 = all at once" onChange={typed('instalments')} />
        </Field>
        <Field label="Interest (%)">
          <Input inputMode="decimal" value={form.interestRate} onChange={typed('interestRate')} />
        </Field>
        <Field label="Fee (KES)">
          <Input inputMode="decimal" value={form.feeAmount} onChange={typed('feeAmount')} />
        </Field>
      </div>
      <p className="-mt-2 text-[13px] text-muted-foreground">
        Interest is for the whole loan, not for a year. Leave it out if it is charged on what you still owe. Leave
        blank anything you don’t know.
      </p>
      <Field label="Most they will lend you now (KES, optional)" className="max-w-72">
        <Input inputMode="decimal" value={form.creditLimit} onChange={typed('creditLimit')} />
      </Field>
      <Check label="This loan is paid off" checked={form.paidOff} onChange={(paidOff) => set({ paidOff })} />
    </>
  );
}
