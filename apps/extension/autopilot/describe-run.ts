import { tabCount } from '../tab-cleanup/use-tab-cleanup';
import type { RunPreview } from './autopilot-tabs';

/** What a run would do, as "park 3 tabs and put 5 tabs to sleep". */
export function describeRun({ toPark, toSleep }: RunPreview): string {
  const parks = `park ${tabCount(toPark.length)}`;
  return toSleep ? `${parks} and put ${tabCount(toSleep.length)} to sleep` : parks;
}
