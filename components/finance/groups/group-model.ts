import type { Group, GroupRequest } from '@/lib/api/service/group-service';

export type Role = GroupRequest['role'];
export type PaidTo = GroupRequest['paidTo'];
export type Frequency = GroupRequest['contributions'][number]['frequency'];
export type Style = GroupRequest['contributions'][number]['style'];

/** What the form holds: numbers stay as typed until saved. */
export interface ContributionForm {
  key: string;
  amount: string;
  members: string;
  startDate: string;
  frequency: Frequency;
  style: Style;
  myTurn: string;
  shareOutDate: string;
}

export interface GroupForm {
  name: string;
  role: Role;
  paidTo: PaidTo;
  paidToRef: string;
  keptInAccountId: string;
  contributions: ContributionForm[];
  lends: boolean;
  lendingRate: string;
  hasDividends: boolean;
  dividendMonth: string;
}

export const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

let keys = 0;
const newKey = () => `c${++keys}`;

export function blankContribution(): ContributionForm {
  return {
    key: newKey(),
    amount: '',
    members: '',
    startDate: '',
    frequency: 'MONTHLY',
    style: 'ROTATING',
    myTurn: '',
    shareOutDate: '',
  };
}

export function copyContribution(c?: ContributionForm): ContributionForm {
  return c ? { ...c, key: newKey() } : blankContribution();
}

export function blankGroup(): GroupForm {
  return {
    name: '',
    role: 'MEMBER',
    paidTo: 'ANOTHER_MEMBER',
    paidToRef: '',
    keptInAccountId: '',
    contributions: [blankContribution()],
    lends: false,
    lendingRate: '10',
    hasDividends: false,
    dividendMonth: '12',
  };
}

const text = (n: number | undefined) => (n == null ? '' : String(n));

export function toForm(group: Group): GroupForm {
  return {
    name: group.name,
    role: group.role,
    paidTo: group.paidTo,
    paidToRef: group.paidToRef ?? '',
    keptInAccountId: group.keptIn?.accountId ?? '',
    contributions: group.contributions.map((c, i) => ({
      key: `${group.id}-${i}`,
      amount: text(c.amount),
      members: text(c.members),
      startDate: c.startDate,
      frequency: c.frequency,
      style: c.style,
      myTurn: text(c.myTurn),
      shareOutDate: c.shareOutDate ?? '',
    })),
    lends: group.lends,
    lendingRate: text(group.lendingRate) || '10',
    hasDividends: group.hasDividends,
    dividendMonth: text(group.dividendMonth) || '12',
  };
}

export const toNumber = (value: string) => {
  const cleaned = value.replace(/[,\s]/g, '');
  return cleaned === '' ? NaN : Number(cleaned);
};

const whole = (value: string, min: number, max: number) => {
  const n = toNumber(value);
  return Number.isInteger(n) && n >= min && n <= max;
};

/** The request to send, or what the user has to put right first. */
export function toRequest(form: GroupForm): { body: GroupRequest } | { errors: string[] } {
  const errors: string[] = [];
  if (!form.name.trim()) errors.push('Give the group a name.');
  form.contributions.forEach((c, i) => {
    const at = form.contributions.length > 1 ? `Contribution ${i + 1}: ` : '';
    if (!(toNumber(c.amount) > 0)) errors.push(`${at}enter the amount each member pays.`);
    if (!whole(c.members, 2, 500)) errors.push(`${at}members must be a number from 2 to 500.`);
    if (!c.startDate) errors.push(`${at}enter when it started.`);
    if (c.style === 'ROTATING' && !whole(c.myTurn, 1, toNumber(c.members) || 500))
      errors.push(`${at}your number in the order must be from 1 to the number of members.`);
  });
  const rate = toNumber(form.lendingRate);
  if (form.lends && !(rate >= 0 && rate <= 100)) errors.push('Interest must be from 0 to 100.');
  if (errors.length) return { errors };

  return {
    body: {
      name: form.name.trim(),
      role: form.role,
      paidTo: form.paidTo,
      paidToRef: form.paidTo === 'MY_MPESA' ? undefined : form.paidToRef.trim() || undefined,
      keptInAccountId: form.keptInAccountId || undefined,
      contributions: form.contributions.map((c) => ({
        amount: toNumber(c.amount),
        members: toNumber(c.members),
        startDate: c.startDate,
        frequency: c.frequency,
        style: c.style,
        myTurn: c.style === 'ROTATING' ? toNumber(c.myTurn) : undefined,
        shareOutDate: c.style === 'POT' ? c.shareOutDate || undefined : undefined,
      })),
      lends: form.lends,
      lendingRate: form.lends ? rate : undefined,
      hasDividends: form.hasDividends,
      dividendMonth: form.hasDividends ? Number(form.dividendMonth) : undefined,
    },
  };
}

/** The date of turn `index` (0 is turn 1). A month without that day gives its last one, as the backend does. */
export function turnDate(startDate: string, frequency: Frequency, index: number): Date {
  const [year, month, day] = startDate.split('-').map(Number);
  if (frequency === 'DAILY' || frequency === 'WEEKLY') {
    return new Date(Date.UTC(year, month - 1, day + index * (frequency === 'WEEKLY' ? 7 : 1)));
  }
  const months = month - 1 + index * (frequency === 'QUARTERLY' ? 3 : 1);
  const last = new Date(Date.UTC(year, months + 1, 0)).getUTCDate();
  return new Date(Date.UTC(year, months, Math.min(day, last)));
}

/** An account's name with the end of its number, unless the name has it. */
export function withNumber(name: string, last4?: string) {
  return last4 && !name.includes(last4) ? `${name} ••${last4}` : name;
}
