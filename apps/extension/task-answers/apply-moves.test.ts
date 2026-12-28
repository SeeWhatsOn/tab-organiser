import { describe, expect, it } from 'vitest';
import { findTabsToMove, keepAgreed, toAnswers } from './apply-moves';

const KYOTO = { id: 1, url: 'https://trip.test/kyoto', title: 'Kyoto' };
const OSAKA = { id: 2, url: 'https://trip.test/osaka', title: 'Osaka' };
const CAKE = { id: 3, url: 'https://food.test/cake', title: 'Cake' };
const QUESTION = { task: 'Trip', tabs: [KYOTO, OSAKA, CAKE] };
const MOVES = new Map([
  [OSAKA.url, null],
  [CAKE.url, 'Baking'],
]);

describe('toAnswers', () => {
  it('corrects the pages that were moved, and says yes to the rest', () => {
    expect(toAnswers(QUESTION, MOVES, [])).toEqual([
      { url: KYOTO.url, title: 'Kyoto', task: 'Trip' },
      { url: OSAKA.url, title: 'Osaka', task: null, notTask: 'Trip' },
      { url: CAKE.url, title: 'Cake', task: 'Baking', notTask: 'Trip' },
    ]);
  });

  it('says nothing about a page the user has moved away since the question was shown', () => {
    const openTabs = [
      { ...KYOTO, task: 'Baking' },
      { ...OSAKA, task: 'trip' },
    ];
    const answers = toAnswers(QUESTION, new Map(), openTabs);
    expect(answers.map(({ title }) => title)).toEqual(['Osaka', 'Cake']);
  });
});

describe('keepAgreed', () => {
  it('takes tabs out of an old suggestion that goes against an answer', () => {
    const group = { name: 'Trip', tabIds: [1, 2, 3, 4], reason: '' };
    const answers = [
      { url: KYOTO.url, title: 'Kyoto', task: 'trip' },
      { url: OSAKA.url, title: 'Osaka', task: null, notTask: 'Trip' },
      { url: CAKE.url, title: 'Cake', task: 'Baking', notTask: 'Trip' },
    ];
    const other = { id: 4, url: 'https://trip.test/nara', title: 'Nara' };
    expect(keepAgreed(group, [KYOTO, OSAKA, CAKE, other], answers).tabIds).toEqual([1, 4]);
  });
});

describe('findTabsToMove', () => {
  const grouped = { incognito: false, groupTitle: 'trip' };

  it('finds every tab of a moved page that is still in the wrong group, by where it goes', () => {
    const copy = { ...CAKE, id: 4, url: `${CAKE.url}?utm_source=mail` };
    const tabs = [KYOTO, OSAKA, CAKE, copy].map((tab) => ({ ...tab, ...grouped }));
    expect(findTabsToMove(tabs, 'Trip', MOVES)).toEqual([
      { to: null, tabIds: [2] },
      { to: 'Baking', tabIds: [3, 4] },
    ]);
  });

  it('leaves tabs in another group, in none, or in an incognito window', () => {
    const tabs = [
      { ...OSAKA, incognito: false },
      { ...OSAKA, ...grouped, groupTitle: 'Mine' },
      { ...CAKE, ...grouped, incognito: true },
    ];
    expect(findTabsToMove(tabs, 'Trip', MOVES)).toEqual([]);
  });
});
