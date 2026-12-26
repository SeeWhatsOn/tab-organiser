import { isSaveTime } from './step-settings';

/** The units the time before saving a group can be typed in, in minutes. */
export const TIME_UNITS = { minutes: 1, hours: 60, days: 24 * 60 };
export type TimeUnit = keyof typeof TIME_UNITS;

/** Reads a typed time as minutes. Undefined if it isn't a whole number, or is too short or long. */
export function readSaveTime(amount: string, unit: TimeUnit): number | undefined {
  if (!/^\d+$/.test(amount.trim())) return undefined;
  const minutes = Number(amount) * TIME_UNITS[unit];
  return isSaveTime(minutes) ? minutes : undefined;
}

/** Shows a time in the largest unit that gives a whole number. */
export function splitSaveTime(minutes: number): { amount: number; unit: TimeUnit } {
  const unit =
    (['days', 'hours'] as const).find((each) => minutes % TIME_UNITS[each] === 0) ?? 'minutes';
  return { amount: minutes / TIME_UNITS[unit], unit };
}
