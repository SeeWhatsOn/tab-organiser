import type { ParkResult } from '../park-list/park-tabs';

/** Says what didn't go as the nudge offered. Undefined if it all did. */
export function describeShortfall(
  offered: number,
  { counts, backUpError }: ParkResult,
): string | undefined {
  const { parked, waiting } = counts;
  if (parked >= offered && !backUpError) return undefined;
  return [
    `Parked ${parked} of ${offered}.`,
    waiting > 0 && `${waiting} may be asking if you want to leave.`,
    parked + waiting < offered && 'The rest changed, or no longer needed parking.',
    backUpError && `Not copied to bookmarks: ${backUpError}`,
  ]
    .filter(Boolean)
    .join(' ');
}
