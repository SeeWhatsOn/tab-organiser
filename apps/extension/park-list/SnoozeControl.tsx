import { useId, useState } from 'react';
import { formatWhen } from '../autopilot/format-when';
import { parseChosenTime, snoozeEnd, type SnoozeChoice } from './snooze-time';
import './park-list.css';

const CHOICES: { choice: SnoozeChoice; label: string }[] = [
  { choice: 'two-hours', label: '2 hours' },
  { choice: 'tomorrow', label: 'Tomorrow' },
  { choice: 'next-week', label: 'Next week' },
];

/** Closes one tab until a time the user picks. Shows the times under the row it is in. */
export function SnoozeControl({
  title,
  isBusy,
  onSnooze,
}: {
  title: string;
  isBusy: boolean;
  onSnooze(until: number): void;
}) {
  const id = useId();
  /** When the times were shown. Undefined while they are hidden. */
  const [shownAt, setShownAt] = useState<number>();
  const [chosen, setChosen] = useState('');
  const [problem, setProblem] = useState('');

  function snooze(until: number) {
    if (isBusy) return;
    setShownAt(undefined);
    onSnooze(until);
  }

  function snoozeUntilChosen() {
    const until = parseChosenTime(chosen, Date.now());
    if (until === undefined) setProblem('Pick a date and time to come.');
    else snooze(until);
  }

  return (
    <>
      <button
        aria-label={`Snooze: ${title}`}
        aria-expanded={shownAt !== undefined}
        aria-controls={id}
        onClick={() => setShownAt(shownAt === undefined ? Date.now() : undefined)}
      >
        Snooze
      </button>
      <div id={id} className="snooze-times" role="group" aria-label={`Snooze ${title} until`}>
        {shownAt !== undefined && (
          <>
            {CHOICES.map(({ choice, label }) => (
              <button
                key={choice}
                aria-disabled={isBusy}
                onClick={() => snooze(snoozeEnd(choice, Date.now()))}
              >
                {label} <small>({formatWhen(snoozeEnd(choice, shownAt), shownAt)})</small>
              </button>
            ))}
            <input
              type="datetime-local"
              aria-label="Date and time"
              value={chosen}
              onChange={(event) => {
                setChosen(event.target.value);
                setProblem('');
              }}
            />
            <button aria-disabled={isBusy} onClick={snoozeUntilChosen}>
              Snooze until then
            </button>
            {problem && <p role="alert">{problem}</p>}
          </>
        )}
      </div>
    </>
  );
}
