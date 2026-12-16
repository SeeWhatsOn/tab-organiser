import { useEffect, useState } from 'react';
import { errorMessage } from '../read-later/error-message';
import type { ShowError } from '../read-later/use-read-later';
import { weeklyRecap } from './chrome-weekly-recap';
import { describeRecap } from './describe-recap';
import type { Recap } from './weekly-recap';

/** Last week's recap in the popup. Shows nothing once dismissed, or if there is nothing to tell. */
export function WeeklyRecapPanel({
  now,
  showError,
  onDismissed,
}: {
  now: number;
  showError: ShowError;
  /** Shows the message, and moves keyboard focus off the button that has gone. */
  onDismissed(message: string): void;
}) {
  const [recap, setRecap] = useState<Recap>();

  useEffect(() => {
    weeklyRecap
      .toShow(now)
      .then(setRecap)
      .catch((e: unknown) => showError(`Could not read your weekly recap: ${errorMessage(e)}`));
  }, [now, showError]);

  if (!recap) return null;

  function dismiss(week: string) {
    weeklyRecap
      .dismiss(week)
      .then(() => {
        setRecap(undefined);
        onDismissed('Recap dismissed. The next one comes after this week.');
      })
      .catch((e: unknown) => showError(`Could not dismiss the recap: ${errorMessage(e)}`));
  }

  // Tabs restored last week may have been parked before it, so this can only undersell.
  const mostStayedParked = recap.restored < recap.parked / 2;

  return (
    <section aria-labelledby="weekly-recap-heading">
      <h2 id="weekly-recap-heading">Your week in tabs</h2>
      <p>
        {describeRecap(recap)}
        {mostStayedParked && ' Most of what you parked could stay parked. Nice.'}
      </p>
      <button onClick={() => dismiss(recap.week)}>Dismiss recap</button>
    </section>
  );
}
