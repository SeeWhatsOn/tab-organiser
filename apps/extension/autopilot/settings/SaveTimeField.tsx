import { useId, useState } from 'react';
import { readSaveTime, splitSaveTime, TIME_UNITS, type TimeUnit } from './save-time';

/**
 * Sets how long a group goes unused before it is saved, in minutes, hours or days. Give it a `key` of
 * the saved minutes, so it starts again when they change elsewhere.
 */
export function SaveTimeField({
  minutes,
  onSave,
}: {
  minutes: number;
  onSave(minutes: number): void;
}) {
  const problemId = useId();
  const [typed, setTyped] = useState(() => toTyped(minutes));
  const time = readSaveTime(typed.amount, typed.unit);

  // Saved on leaving the field or with Enter, so "10 days" isn't saved as "1 day" on the way.
  function save(next = typed) {
    const nextTime = readSaveTime(next.amount, next.unit);
    if (nextTime !== undefined && nextTime !== minutes) onSave(nextTime);
  }

  function pickUnit(unit: TimeUnit) {
    const next = { ...typed, unit };
    setTyped(next);
    save(next);
  }

  return (
    <div className="autopilot-time">
      <label>
        Save groups I haven’t used for{' '}
        <input
          inputMode="numeric"
          size={4}
          value={typed.amount}
          aria-invalid={time === undefined}
          aria-describedby={time === undefined ? problemId : undefined}
          onChange={(event) => setTyped({ ...typed, amount: event.target.value })}
          onBlur={() => save()}
          onKeyDown={(event) => event.key === 'Enter' && save()}
        />
      </label>{' '}
      <select
        aria-label="Unit"
        value={typed.unit}
        onChange={(event) => pickUnit(event.target.value as TimeUnit)}
      >
        {Object.keys(TIME_UNITS).map((unit) => (
          <option key={unit}>{unit}</option>
        ))}
      </select>
      {time === undefined && (
        <p id={problemId} role="alert">
          Enter a whole number, from 10 minutes to 365 days. The time was not changed.
        </p>
      )}
    </div>
  );
}

function toTyped(minutes: number): { amount: string; unit: TimeUnit } {
  const { amount, unit } = splitSaveTime(minutes);
  return { amount: String(amount), unit };
}
