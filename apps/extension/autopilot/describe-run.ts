import { tabCount } from '../messages/tab-count';
import type { RunPreview } from './autopilot-tabs';

/** The most tabs named for each step, so the log stays readable. */
const MAX_TITLES = 5;

/** What a run would do, as "group tabs by task, park 3 tabs and put 5 tabs to sleep". */
export function describeRun({ groups, toSave, toPark, toSleep }: RunPreview): string {
  const steps = [
    groups && 'group tabs by task',
    toSave && `save and close ${toSave.length} unused ${toSave.length === 1 ? 'group' : 'groups'}`,
    toPark && `park ${tabCount(toPark.length)}`,
    toSleep && `put ${tabCount(toSleep.length)} to sleep`,
  ].filter((step) => typeof step === 'string');
  const last = steps.pop();
  if (last === undefined) return 'do nothing, because every step is off';
  return steps.length > 0 ? `${steps.join(', ')} and ${last}` : last;
}

/** What the first run left for later, as sentences for the log. */
export function describeLater({ toSave = [], toPark = [], toSleep = [] }: RunPreview): string {
  const steps = [
    toPark.length > 0 && `park ${tabCount(toPark.length)} (${listTitles(toPark)})`,
    toSleep.length > 0 && `put ${tabCount(toSleep.length)} to sleep (${listTitles(toSleep)})`,
    toSave.length > 0 &&
      `save and close these groups: ${toSave.map(({ name }) => name).join(', ')}`,
  ].filter((step) => typeof step === 'string');
  const last = steps.pop();
  if (last === undefined) return 'There is nothing to put to sleep or save yet.';
  return `Later runs would ${steps.length > 0 ? `${steps.join(', ')}, and ${last}` : last}.`;
}

function listTitles(titles: string[]): string {
  const more = titles.length - MAX_TITLES;
  return titles.slice(0, MAX_TITLES).join(', ') + (more > 0 ? ` and ${more} more` : '');
}
