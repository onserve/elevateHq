import Link from 'next/link';
import { unstable_rethrow } from 'next/navigation';
import { amount } from '@/components/finance/overview/format';
import { Button } from '@/components/ui/button';
import { getGoalDetails, getGoals, type Goal, type GoalListItem } from '@/lib/api/service/goal-service';
import { Bar, Card } from './card';

const MONEY = /^(kes|ksh|kshs)?$/i;

/** Up to three goals. The list has no current value, so each is read on its own; null when the list fails. */
async function load(): Promise<(GoalListItem & Partial<Goal>)[] | null> {
  try {
    const page = await getGoals({ size: 3 });
    return await Promise.all(
      (page?.content ?? []).slice(0, 3).map(async (goal) => {
        try {
          return { ...goal, ...(await getGoalDetails(goal.id!)) };
        } catch (error) {
          unstable_rethrow(error);
          return goal;
        }
      }),
    );
  } catch (error) {
    unstable_rethrow(error);
    return null;
  }
}

export async function GoalsCard() {
  const goals = await load();

  return (
    <Card id="goals" title="Goals" href="/goals" link="All goals">
      {goals === null ? (
        <p className="text-sm text-muted-foreground">Couldn’t load your goals. Reload the page to try again.</p>
      ) : !goals.length ? (
        <div className="flex flex-col items-start gap-3">
          <p className="text-sm text-muted-foreground">You have no goals yet.</p>
          <Button asChild variant="outline">
            <Link href="/goals">Create a goal</Link>
          </Button>
        </div>
      ) : (
        <ul className="mt-2 flex flex-col gap-4">
          {goals.map((goal) => {
            const { currentValue, targetValue, unit = '' } = goal;
            const percent =
              currentValue != null && targetValue ? Math.round((100 * currentValue) / targetValue) : (goal.completion ?? 0);
            return (
              <li key={goal.id}>
                <div className="flex justify-between gap-3 text-sm">
                  <span>{goal.title}</span>
                  <span className="whitespace-nowrap tabular-nums">
                    {currentValue != null && targetValue != null ? (
                      <>
                        <strong>{amount(currentValue)}</strong> of {amount(targetValue)}
                        {!MONEY.test(unit) && ` ${unit}`}
                      </>
                    ) : (
                      <strong>{percent}%</strong>
                    )}
                  </span>
                </div>
                <Bar label={`${goal.title}: ${percent}%`} percent={percent} colour="bg-blue-600" />
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}
