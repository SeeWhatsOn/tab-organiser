import type { EvalCase, GroupCase, NewTabsCase } from '../src/eval-case';
import type { WaitingCase } from '../src/scenario-case';
import { eveningBrowsing } from './evening-browsing';
import { messyWindow } from './messy-window';
import { onePageAtATime } from './one-page-at-a-time';
import { oneSiteManyTopics } from './one-site-many-topics';
import { privatePages } from './private-pages';
import { bugHuntLooksLikeDrift, taxReturnToVolcanoes } from './rabbit-holes';
import { researchTrail } from './research-trail';
import { sameWordsDifferentMeanings } from './same-words-different-meanings';
import { tripResearch } from './trip-research';
import { twoClearTopics } from './two-clear-topics';
import { workAndHomeAreas, workAndHomeTopics } from './work-and-home';
import { workAndShopping } from './work-and-shopping';

const groupCases: GroupCase[] = [
  twoClearTopics,
  tripResearch,
  workAndShopping,
  sameWordsDifferentMeanings,
  messyWindow,
  eveningBrowsing,
  oneSiteManyTopics,
];

const sortedWindows: Omit<NewTabsCase, 'kind'>[] = [
  { ...tripResearch, topicNames: ['Japan trip'] },
  { ...messyWindow, topicNames: ['New kitchen', 'React', 'Dinosaur party', 'Running'] },
  { ...eveningBrowsing, topicNames: ['Cats', 'Job hunt', 'Film night'] },
  { ...oneSiteManyTopics, topicNames: ['Baking bread', 'House plants', 'Learning Spanish'] },
];

const arrivingOneByOne: GroupCase[] = [
  onePageAtATime,
  twoClearTopics,
  tripResearch,
  eveningBrowsing,
  oneSiteManyTopics,
];

/** Every case, from easy to hard. All tabs are made up. Never add tabs from real browsing. */
export const cases: EvalCase[] = [
  ...groupCases,
  ...groupCases.map((each) => ({ ...each, kind: 'topics' as const })),
  ...sortedWindows.map((each) => ({ ...each, kind: 'new tabs, tier 2 alone' as const })),
  ...sortedWindows.map((each) => ({ ...each, kind: 'new tabs, tier 2 and AI' as const })),
  ...arrivingOneByOne.map((each) => ({ ...each, kind: 'topics, one tab at a time' as const })),
];

/** The situations in the README, for the parts that can already run. Scored apart from the rest. */
export const scenarioCases: EvalCase[] = [
  { ...researchTrail, kind: 'topics' },
  { ...workAndHomeTopics, kind: 'topics' },
  { ...researchTrail, kind: 'topics, one tab at a time' },
  { ...workAndHomeTopics, kind: 'topics, one tab at a time' },
];

/** The situations that need a feature that isn't built yet. */
export const waitingCases: WaitingCase[] = [
  privatePages,
  workAndHomeAreas,
  taxReturnToVolcanoes,
  bugHuntLooksLikeDrift,
];
