import { morningAfter } from '../autopilot/pause-end';

const TWO_HOURS_MS = 2 * 60 * 60_000;

/** How long to snooze a tab, without picking a time. */
export type SnoozeChoice = 'two-hours' | 'tomorrow' | 'next-week';

/**
 * Works out when a tab snoozed now opens again. Tomorrow is 8:00 on the next calendar day, as for
 * pausing Autopilot. Next week is 8:00 on the next Monday, which is never today.
 */
export function snoozeEnd(choice: SnoozeChoice, now: number): number {
  if (choice === 'two-hours') return now + TWO_HOURS_MS;
  if (choice === 'tomorrow') return morningAfter(1, now);
  const daysSinceMonday = (new Date(now).getDay() + 6) % 7;
  return morningAfter(7 - daysSinceMonday, now);
}

/** Reads the value of a date and time field as local time. Undefined unless it is to come. */
export function parseChosenTime(value: string, now: number): number | undefined {
  const time = new Date(value).getTime();
  return time > now ? time : undefined;
}
