import './age-threshold.css';

const HOUR_CHOICES = [1, 6, 12, 24, 3 * 24, 7 * 24, 14 * 24, 30 * 24];

function formatHours(hours: number): string {
  const [count, unit] = hours % 24 === 0 ? [hours / 24, 'day'] : [hours, 'hour'];
  return `${count} ${unit}${count === 1 ? '' : 's'}`;
}

/** Lets the user pick how long a tab can go unused before it is suggested for closing. */
export function AgeThresholdSetting({
  staleAfterHours,
  onChange,
}: {
  /** Undefined until the saved value has been read. */
  staleAfterHours: number | undefined;
  onChange(hours: number): void;
}) {
  if (staleAfterHours === undefined) return null;

  // A valid saved value may not be one of the choices, so add it rather than show the wrong one.
  const choices = [...new Set([...HOUR_CHOICES, staleAfterHours])].toSorted((a, b) => a - b);

  return (
    <label className="age-threshold">
      Suggest closing tabs not used for
      <select value={staleAfterHours} onChange={(event) => onChange(Number(event.target.value))}>
        {choices.map((hours) => (
          <option key={hours} value={hours}>
            {formatHours(hours)}
          </option>
        ))}
      </select>
    </label>
  );
}
