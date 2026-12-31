import { amount, comparableBorrowed, monthShort } from '@/components/finance/overview/format';
import type { Loan, LoanRequest } from '@/lib/api/service/loan-service';

export type LenderType = LoanRequest['lenderType'];

export const LENDERS: [LenderType, string][] = [
  ['LOAN_APP', 'A loan app'],
  ['SACCO', 'A SACCO'],
  ['GROUP', 'One of my groups'],
  ['BANK', 'A bank'],
  ['OTHER', 'Someone else'],
];

/** The form as typed: numbers and dates stay strings until saved. */
export interface LoanForm {
  name: string;
  lenderType: LenderType;
  accountId: string;
  groupId: string;
  principal: string;
  disbursedOn: string;
  dueOn: string;
  instalments: string;
  interestRate: string;
  feeAmount: string;
  creditLimit: string;
  paidOff: boolean;
}

export const blankLoan = (): LoanForm => ({
  name: '',
  lenderType: 'LOAN_APP',
  accountId: '',
  groupId: '',
  principal: '',
  disbursedOn: '',
  dueOn: '',
  instalments: '',
  interestRate: '',
  feeAmount: '',
  creditLimit: '',
  paidOff: false,
});

const text = (value: number | undefined | null) => (value == null ? '' : String(value));

export function toForm(loan: Loan): LoanForm {
  return {
    name: loan.name,
    lenderType: loan.lenderType,
    accountId: loan.account?.accountId ?? '',
    groupId: loan.group?.id ?? '',
    principal: text(loan.principal),
    disbursedOn: loan.disbursedOn ?? '',
    dueOn: loan.dueOn ?? '',
    instalments: text(loan.instalments),
    interestRate: text(loan.interestRate),
    feeAmount: text(loan.feeAmount),
    creditLimit: text(loan.creditLimit),
    // The user's own word only: a loan the statements show as paid off must not get it on saving.
    paidOff: loan.paidOffByUser,
  };
}

/** Checks what the backend checks, so the user reads it in the form's words. */
export function toRequest(form: LoanForm): { body: LoanRequest } | { errors: string[] } {
  const errors: string[] = [];
  const name = form.name.trim();
  if (!name) errors.push('Give the loan a name.');
  const byGroup = form.lenderType === 'GROUP';
  if (byGroup && !form.groupId) errors.push('Choose the group that lent it.');

  // Blank means not known. Commas are how people write thousands.
  const number = (typed: string, ok: (n: number) => boolean, error: string, pattern = /^\d{1,12}(\.\d{1,2})?$/) => {
    const value = typed.replaceAll(',', '').trim();
    if (!value) return undefined;
    if (pattern.test(value) && ok(Number(value))) return Number(value);
    errors.push(error);
    return undefined;
  };
  const principal = number(form.principal, (n) => n > 0, 'The amount borrowed must be more than 0.');
  // A comma here is a decimal mark, not thousands: dropping it would turn 7,5 into 75.
  const commaInInterest = form.interestRate.includes(',');
  if (commaInInterest) errors.push('Write interest with a point, not a comma: 7.5.');
  const interestRate = commaInInterest
    ? undefined
    : number(form.interestRate, (n) => n <= 100, 'Interest must be from 0 to 100.');
  const feeAmount = number(form.feeAmount, () => true, 'The fee must be a sum of money.');
  const creditLimit = number(form.creditLimit, () => true, 'The limit must be a sum of money.');
  const instalments = number(
    form.instalments,
    (n) => n >= 1 && n <= 600,
    'Instalments must be a whole number from 1 to 600.',
    /^\d+$/,
  );
  if (form.disbursedOn && form.dueOn && form.dueOn < form.disbursedOn) {
    errors.push('It must be due on or after the day it was paid out.');
  }
  if (errors.length) return { errors };

  return {
    body: {
      name,
      lenderType: form.lenderType,
      accountId: byGroup ? undefined : form.accountId || undefined,
      groupId: byGroup ? form.groupId : undefined,
      principal,
      disbursedOn: form.disbursedOn || undefined,
      dueOn: form.dueOn || undefined,
      instalments,
      interestRate,
      feeAmount,
      creditLimit,
      paidOff: form.paidOff,
    },
  };
}

const date = (iso: string) => `${Number(iso.slice(8, 10))} ${monthShort(iso.slice(0, 7))} ${iso.slice(0, 4)}`;

export function owedText(loan: Loan) {
  if (loan.status === 'PAID_OFF') return 'Paid off';
  if (loan.owed == null) return 'Amount owed not known';
  const borrowed = comparableBorrowed({ ...loan, borrowed: loan.principal });
  return `${amount(loan.owed)} owed${borrowed ? ` of ${amount(borrowed)}` : ''}`;
}

/** What else is known of a loan, in a line. */
export function details(loan: Loan) {
  return [
    loan.group?.name ?? loan.account?.name ?? LENDERS.find(([type]) => type === loan.lenderType)?.[1],
    loan.repaid > 0 && `${amount(loan.repaid)} repaid`,
    loan.status === 'ACTIVE' && loan.dueOn && `due ${date(loan.dueOn)}`,
  ]
    .filter(Boolean)
    .join(' · ');
}
