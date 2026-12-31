import { unstable_rethrow } from 'next/navigation';
import { amount, listed, monthName } from '@/components/finance/overview/format';
import { day } from '@/components/finance/groups/group-figures';
import { getGroupFigures, getGroups, type Group, type GroupFigures } from '@/lib/api/service/group-service';
import { Bar, Card } from './card';

const EVERY = { DAILY: 'daily', WEEKLY: 'weekly', MONTHLY: 'monthly', QUARTERLY: 'every three months' } as const;
const longMonth = new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' });

async function load(month: string) {
  try {
    const [groups, cards] = await Promise.all([getGroups(), getGroupFigures(month || undefined)]);
    return { groups, month: cards.month, figures: cards.groups ?? [] };
  } catch (error) {
    unstable_rethrow(error);
    return null;
  }
}

type Contribution = Group['contributions'][number];

/** One line of the card: a treasurer's group, or one of a member's contributions. */
function Entry({ group, contribution, figures, month, last }: {
  group: Group;
  contribution?: Contribution;
  figures?: GroupFigures;
  month: string;
  last: boolean;
}) {
  const treasurer = group.role === 'TREASURER';
  const several = !treasurer && group.contributions.length > 1;
  const collected = figures?.collected;
  const turn = !treasurer && contribution?.style === 'ROTATING' ? contribution : undefined;
  const members = turn?.members ?? 0;
  const notes: string[] = [];

  if (treasurer) {
    if (collected?.expected || collected?.amount) {
      const of = collected.expected ? ` of ${amount(collected.expected)}` : '';
      notes.push(`Collected ${amount(collected.amount ?? 0)}${of}${month && ` in ${monthName(month)}`}`);
    }
    if (collected?.behind?.length) notes.push(`behind: ${listed(collected.behind.map((m) => m.name ?? 'Unnamed'))}`);
    if (figures?.pot?.amount != null) notes.push(`pot ${amount(figures.pot.amount)}`);
  } else {
    if (turn?.myTurnOn) {
      const receive = turn.fromTheOthers != null ? `, you receive ${amount(turn.fromTheOthers)}` : '';
      notes.push(`Your turn: ${longMonth.format(new Date(`${turn.myTurnOn}T00:00:00Z`))}${receive}`);
    } else if (figures?.putIn && month) notes.push(`You put in ${amount(figures.putIn)} in ${monthName(month)}`);
  }
  // What the user owes the group, once for the group.
  if (last) {
    for (const loan of figures?.loans ?? []) {
      const owed = loan.owed == null ? '' : ` ${amount(loan.owed)}`;
      notes.push(`${loan.name}${owed}${loan.dueOn ? ` due ${day(loan.dueOn)}` : ''}`);
    }
  }

  const title = several && contribution ? `${group.name}: ${amount(contribution.amount ?? 0)} round` : group.name;
  const terms = [
    contribution && EVERY[contribution.frequency!],
    turn ? `${members} members` : contribution && `${amount(contribution.amount ?? 0)} each`,
  ].filter(Boolean);

  return (
    <li>
      <div className="flex justify-between gap-3 text-sm">
        <span>
          {title} {terms.length > 0 && <span className="text-muted-foreground">· {terms.join(', ')}</span>}
        </span>
        <span>{treasurer ? 'Treasurer' : 'Member'}</span>
      </div>
      {treasurer && !!collected?.expected && (
        <Bar
          label={`Collected ${amount(collected.amount ?? 0)} of ${amount(collected.expected)}`}
          percent={(100 * (collected.amount ?? 0)) / collected.expected}
          colour="bg-violet-600"
        />
      )}
      {turn && members > 0 && members <= 30 && (
        <div role="img" aria-label={`${members} turns; yours is number ${turn.myTurn}`} className="mt-1.5 flex gap-0.5">
          {Array.from({ length: members }, (_, i) => (
            <span key={i} className={`h-2 flex-1 rounded-sm ${i + 1 === turn.myTurn ? 'bg-blue-600' : 'bg-muted'}`} />
          ))}
        </div>
      )}
      {notes.length > 0 && <p className="mt-1.5 text-[13px]">{notes.join(' · ')}</p>}
    </li>
  );
}

export async function GroupsCard({ month }: { month: string }) {
  const data = await load(month);

  return (
    <Card id="groups" title="Your groups" href="/finance" link="On Finance">
      {!data ? (
        <p className="text-sm text-muted-foreground">Couldn’t load your groups. Reload the page to try again.</p>
      ) : !data.groups.length ? (
        <p className="text-sm text-muted-foreground">You have no groups yet.</p>
      ) : (
        <ul className="mt-2 flex flex-col gap-4">
          {data.groups.flatMap((group) => {
            const all = group.contributions ?? [];
            const shown = group.role === 'TREASURER' ? all.slice(0, 1) : all;
            return (shown.length ? shown : [undefined]).map((contribution, i, list) => (
              <Entry
                key={`${group.id}-${i}`}
                group={group}
                contribution={contribution}
                figures={data.figures.find((f) => f.groupId === group.id)}
                month={data.month ?? ''}
                last={i === list.length - 1}
              />
            ));
          })}
        </ul>
      )}
    </Card>
  );
}
