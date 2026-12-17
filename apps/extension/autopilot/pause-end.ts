/** The hour, in local time, when a pause or a snooze until another day ends. */
const MORNING_HOUR = 8;
const HOUR_MS = 60 * 60_000;

/** How long to pause for. */
export type PauseChoice = 'hour' | 'tomorrow' | 'until-resumed';

/** When a pause ends: a time, or only once the user turns Autopilot back on. */
export type PauseEnd = number | 'until-resumed';

/**
 * Works out when a pause that starts now ends. Tomorrow means 8:00 on the next calendar day, not
 * midnight, so a pause late in the evening doesn't end while the user is still at work.
 */
export function pauseEnd(choice: PauseChoice, now: number): PauseEnd {
  if (choice === 'until-resumed') return choice;
  if (choice === 'hour') return now + HOUR_MS;
  return morningAfter(1, now);
}

/** 8:00 local time, this many calendar days from today. */
export function morningAfter(days: number, now: number): number {
  const today = new Date(now);
  // Built from the calendar, because a day is 23 or 25 hours long when the clocks change.
  const day = today.getDate() + days;
  return new Date(today.getFullYear(), today.getMonth(), day, MORNING_HOUR).getTime();
}
