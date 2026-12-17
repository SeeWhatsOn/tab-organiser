/**
 * Names a week by the date of its Monday, in local time, such as "2026-10-05". Weeks start at
 * midnight on Monday. A date rather than a time, so it survives a change of time zone.
 */
export function weekOf(now: number): string {
  return dateName(mondayOf(now, 0));
}

/** Names the week before the one `now` is in. */
export function weekBefore(now: number): string {
  return dateName(mondayOf(now, -1));
}

// Built from the calendar, because a week isn't always 7 x 24 hours when the clocks change.
function mondayOf(now: number, weeksLater: number): Date {
  const today = new Date(now);
  const daysSinceMonday = (today.getDay() + 6) % 7;
  const day = today.getDate() - daysSinceMonday + weeksLater * 7;
  return new Date(today.getFullYear(), today.getMonth(), day);
}

function dateName(date: Date): string {
  return `${date.getFullYear()}-${twoDigits(date.getMonth() + 1)}-${twoDigits(date.getDate())}`;
}

function twoDigits(value: number): string {
  return String(value).padStart(2, '0');
}
