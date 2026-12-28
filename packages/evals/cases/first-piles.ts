import type { GroupCase } from '../src/eval-case';
import { eveningBrowsing } from './evening-browsing';
import { messyWindow } from './messy-window';
import { oneSiteManyTasks } from './one-site-many-tasks';
import { researchTrail } from './research-trail';
import { sameWordsDifferentMeanings } from './same-words-different-meanings';
import { tripResearch } from './trip-research';
import { twoClearTasks } from './two-clear-tasks';
import { workAndHomeTasks } from './work-and-home';
import { workAndShopping } from './work-and-shopping';

type Part = Pick<GroupCase, 'tabs' | 'expect'>;

/**
 * Windows that were never sorted, each larger than the sample the text model starts from. In a
 * smaller one, starting from a sample changes nothing.
 */
export const firstPiles: Omit<GroupCase, 'kind'>[] = [
  { name: messyWindow.name, tabs: messyWindow.tabs, expect: messyWindow.expect },
  joinCases('Evening pile', [
    eveningBrowsing,
    twoClearTasks,
    oneSiteManyTasks,
    sameWordsDifferentMeanings,
  ]),
  joinCases('Work pile', [
    workAndShopping,
    researchTrail,
    sameWordsDifferentMeanings,
    workAndHomeTasks,
  ]),
  joinCases('Home pile', [tripResearch, messyWindow, eveningBrowsing, oneSiteManyTasks]),
];

/**
 * Puts several cases in one window. Tabs that had to stay alone aren't scored, because they could
 * fit something from another case. Tasks from different cases must stay apart instead.
 */
function joinCases(name: string, parts: Part[]): Omit<GroupCase, 'kind'> {
  const joined = parts.map(({ tabs, expect }, index) => {
    const before = parts.slice(0, index).reduce((sum, part) => sum + part.tabs.length, 0);
    const renumber = (lists: number[][] = []) => lists.map((ids) => ids.map((id) => id + before));
    return {
      tabs: tabs.map((each) => ({ ...each, id: each.id + before })),
      together: renumber(expect.together),
      apart: renumber(expect.apart),
    };
  });
  const firstTabs = joined.map(({ together }) => together.flatMap(([first]) => first ?? []));
  const acrossCases = firstTabs.flatMap((ids, index) =>
    firstTabs.slice(index + 1).flatMap((others) => ids.map((id) => [id, ...others.slice(0, 1)])),
  );
  return {
    name: `${name} of ${joined.flatMap(({ tabs }) => tabs).length} tabs`,
    tabs: joined.flatMap(({ tabs }) => tabs),
    expect: {
      together: joined.flatMap(({ together }) => together),
      apart: [...joined.flatMap(({ apart }) => apart), ...acrossCases],
    },
  };
}
