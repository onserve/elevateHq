import Link from 'next/link';
import { Button } from '@/components/ui/button';
import type { LoanCard, LoanCards } from '@/lib/api/service/overview-service';
import { amount, monthName, monthShort } from './format';

const day = (date: string) => `${Number(date.slice(8, 10))} ${monthShort(date.slice(0, 7))}`;

/** What owed can be set against: nothing when interest, fees or charges may be inside it. */
function principal({ borrowed, owed, interestRate, feeAmount }: LoanCard) {
  if (borrowed == null || interestRate || feeAmount) return null;
  return owed != null && owed > borrowed ? null : borrowed;
}

/** What was repaid of a loan, only where both amounts are known. */
function repaid(loan: LoanCard) {
  const { owed, status } = loan;
  if (status === 'PAID_OFF') return { share: 1, words: 'fully repaid' };
  const borrowed = principal(loan);
  if (borrowed == null || owed == null || borrowed <= 0) return null;
  const paid = Math.max(0, borrowed - owed);
  return {
    share: Math.min(1, paid / borrowed),
    words: paid ? `${amount(paid)} of ${amount(borrowed)} repaid` : 'nothing repaid yet',
  };
}

function sentences(loan: LoanCard) {
  const { nextPayment, dueOn, paidOut, borrowed, borrowedOn, interestRate, limitChange, timesRepaidOnTime } = loan;
  const active = loan.status === 'ACTIVE';
  const lines = [];
  if (active && nextPayment) {
    lines.push(`${nextPayment.expected ? 'Next expected' : 'Next'}: ${amount(nextPayment.amount)} on ${day(nextPayment.on)}.`);
  }
  if (paidOut) {
    lines.push(`Paid out${paidOut.accountName ? ` to ${paidOut.accountName}` : ''} on ${day(paidOut.on)}.`);
  } else if (active && borrowed != null && borrowedOn) {
    const rate = interestRate ? `, plus ${interestRate}%` : '';
    lines.push(`${amount(borrowed)} borrowed in ${monthName(borrowedOn.slice(0, 7))}${rate}.`);
  }
  if (active && !nextPayment && dueOn) lines.push(`Due ${day(dueOn)}.`);
  if (timesRepaidOnTime > 0) {
    lines.push(`Repaid on time ${timesRepaidOnTime} ${timesRepaidOnTime === 1 ? 'time' : 'times in a row'}.`);
  }
  if (limitChange) {
    const way = limitChange.to > limitChange.from ? 'up' : 'down';
    lines.push(`Your limit went ${way} from ${amount(limitChange.from)} to ${amount(limitChange.to)}.`);
  }
  return lines.join(' ');
}

function Owed({ loan }: { loan: LoanCard }) {
  if (loan.status === 'PAID_OFF') return <strong>Paid off</strong>;
  if (loan.owed == null) return <span>Amount owed not known</span>;
  const borrowed = principal(loan);
  return (
    <span>
      <strong>{amount(loan.owed)}</strong> owed{borrowed != null && ` of ${amount(borrowed)}`}
    </span>
  );
}

function cost({ month, costInMonth, costsNotKnown, loans }: LoanCards) {
  const name = monthName(month);
  const unknown = `${costsNotKnown} ${costsNotKnown === 1 ? 'repayment' : 'repayments'}`;
  if (!costInMonth) {
    return costsNotKnown
      ? `What borrowing cost you in ${name} is not known for ${unknown}.`
      : `No borrowing cost recorded in ${name}.`;
  }
  const parts = loans.filter((l) => l.costInMonth > 0).map((l) => `${amount(l.costInMonth)} on ${l.name}`);
  const rest = costsNotKnown ? ` The cost of ${unknown} is not known, so it is not in that.` : '';
  return `Borrowing cost you ${amount(costInMonth)} in ${name}${parts.length ? `: ${parts.join(', ')}` : ''}.${rest}`;
}

export function Loans({ cards, describeLink = false }: { cards: LoanCards; describeLink?: boolean }) {
  // A paid off loan that a later one of the same lender replaced is history.
  const shown = cards.loans.filter((loan) => !(loan.status === 'PAID_OFF' && loan.followedByAnother));
  return (
    <section aria-label="Loans and credit" className="rounded-xl border bg-card px-6 py-5 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-lg font-bold">Loans and credit</h2>
          <p className="text-[13px] text-muted-foreground">What you owe, and what borrowing cost you</p>
        </div>
        {describeLink && (
          <Button asChild variant="outline" size="sm">
            <Link href="/finance/loans">Describe a loan</Link>
          </Button>
        )}
      </div>
      {shown.length ? (
        <>
          <ul className="mt-4 flex flex-col gap-4">
            {shown.map((loan) => {
              const bar = repaid(loan);
              const text = sentences(loan);
              return (
                <li key={loan.loanId} className="flex flex-col gap-1.5 text-sm">
                  <div className="flex flex-wrap justify-between gap-2">
                    <span className="font-semibold">{loan.name}</span>
                    <Owed loan={loan} />
                  </div>
                  {bar && (
                    <div role="img" aria-label={`${loan.name}: ${bar.words}`} className="h-2 rounded-full bg-muted">
                      <div className="h-full rounded-full bg-orange-600" style={{ width: `${100 * bar.share}%` }} />
                    </div>
                  )}
                  {text && <p className="text-xs text-muted-foreground">{text}</p>}
                </li>
              );
            })}
          </ul>
          <p className="mt-4 text-[13px]">{cost(cards)}</p>
        </>
      ) : (
        <p className="mt-4 text-sm text-muted-foreground">No loans recorded.</p>
      )}
    </section>
  );
}
