import type { EvalCase, GroupCase, NewTabsCase } from '../src/eval-case';
import type { WaitingCase } from '../src/scenario-case';
import { eveningBrowsing } from './evening-browsing';
import { firstPiles } from './first-piles';
import { messyWindow } from './messy-window';
import { onePageAtATime } from './one-page-at-a-time';
import { oneSiteManyTasks } from './one-site-many-tasks';
import { privatePages } from './private-pages';
import { bugHuntLooksLikeDrift, taxReturnToVolcanoes } from './rabbit-holes';
import { researchTrail } from './research-trail';
import { sameWordsDifferentMeanings } from './same-words-different-meanings';
import { tripResearch } from './trip-research';
import { twoClearTasks } from './two-clear-tasks';
import { workAndHomeTasks } from './work-and-home';
import { workAndShopping } from './work-and-shopping';

const groupCases: GroupCase[] = [
  twoClearTasks,
  tripResearch,
  workAndShopping,
  sameWordsDifferentMeanings,
  messyWindow,
  eveningBrowsing,
  oneSiteManyTasks,
];

const sortedWindows: Omit<NewTabsCase, 'kind'>[] = [
  { ...tripResearch, taskNames: ['Japan trip'] },
  { ...messyWindow, taskNames: ['New kitchen', 'React', 'Dinosaur party', 'Running'] },
  { ...eveningBrowsing, taskNames: ['Cats', 'Job hunt', 'Film night'] },
  { ...oneSiteManyTasks, taskNames: ['Baking bread', 'House plants', 'Learning Spanish'] },
];

const arrivingOneByOne: GroupCase[] = [
  onePageAtATime,
  twoClearTasks,
  tripResearch,
  eveningBrowsing,
  oneSiteManyTasks,
];

/** Every case, from easy to hard. All tabs are made up. Never add tabs from real browsing. */
export const cases: EvalCase[] = [
  ...groupCases,
  ...groupCases.map((each) => ({ ...each, kind: 'tasks' as const })),
  ...sortedWindows.map((each) => ({ ...each, kind: 'new tabs, tier 2 alone' as const })),
  ...sortedWindows.map((each) => ({ ...each, kind: 'new tabs, tier 2 and AI' as const })),
  ...arrivingOneByOne.map((each) => ({ ...each, kind: 'tasks, one tab at a time' as const })),
];

/** Scored only with a decision model, because without one both ways are the same. */
export const firstPileCases: EvalCase[] = firstPiles.flatMap((each) => [
  { ...each, kind: 'first pile, all to the AI' as const },
  { ...each, kind: 'first pile, from a sample' as const },
]);

/** The situations in the README, for the parts that can already run. Scored apart from the rest. */
export const scenarioCases: EvalCase[] = [
  { ...researchTrail, kind: 'tasks' },
  { ...workAndHomeTasks, kind: 'tasks' },
  { ...researchTrail, kind: 'tasks, one tab at a time' },
  { ...workAndHomeTasks, kind: 'tasks, one tab at a time' },
];

/** The situations that need a feature that isn't built yet. */
export const waitingCases: WaitingCase[] = [
  privatePages,
  taxReturnToVolcanoes,
  bugHuntLooksLikeDrift,
];
