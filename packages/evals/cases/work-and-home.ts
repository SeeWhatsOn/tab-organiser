import { tab, type GroupCase } from '../src/eval-case';

/** A home task starts in the middle of a work one. Both have a "plan", a "budget" and a "quote". */
const tabs = [
  tab(1, 'Spring launch plan - Docs - Larkfield Media', 'https://docs.example/d/spring-launch'),
  tab(2, 'LAR-210 Landing page copy - Larkfield board', 'https://board.example/larkfield/LAR-210'),
  tab(3, 'Bathroom tiles: matt or gloss?', 'https://tiles.example/guides/matt-or-gloss'),
  tab(4, 'Launch budget v4 - Sheets - Larkfield Media', 'https://sheets.example/s/launch-budget'),
  tab(5, 'Bathroom refit quote - Dales Plumbing', 'https://dalesplumbing.example/quotes/5521'),
  tab(6, 'Printer quote for launch flyers', 'https://swiftprint.example/business/quotes/907'),
  tab(7, 'Planning a small bathroom: 12 layouts', 'https://rooms.example/small-bathroom-layouts'),
  tab(8, 'Parents evening: book your slot', 'https://hillsideprimary.example/parents-evening'),
  tab(9, 'Calendar - week 12', 'https://calendar.example/week/12'),
  tab(10, 'Cloudy Focus Mix', 'https://radio.example/mixes/cloudy-focus', { audible: true }),
];

/** The two tasks should be separate topics. */
export const workAndHomeTopics: GroupCase = {
  kind: 'groups',
  name: 'Work and home mixed, as topics',
  tabs,
  expect: {
    together: [
      [1, 2, 4, 6],
      [3, 5, 7],
    ],
    apart: [
      [1, 7],
      [5, 6],
    ],
    ungrouped: [10],
  },
};
