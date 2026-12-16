import type { EvalCase } from '../src/eval-case';
import { messyWindow } from './messy-window';
import { sameWordsDifferentMeanings } from './same-words-different-meanings';
import { tripResearch } from './trip-research';
import { twoClearTopics } from './two-clear-topics';
import { workAndShopping } from './work-and-shopping';

/** Every case, from easy to hard. All tabs are made up. Never add tabs from real browsing. */
export const cases: EvalCase[] = [
  twoClearTopics,
  tripResearch,
  workAndShopping,
  sameWordsDifferentMeanings,
  messyWindow,
];
