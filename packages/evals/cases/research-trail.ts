import { tab, type GroupCase } from '../src/eval-case';

/** Someone works out whether to get a heat pump, with everyday pages opened along the way. */
export const researchTrail: GroupCase = {
  kind: 'groups',
  name: 'Research trail with everyday pages in between',
  tabs: [
    tab(1, 'Do heat pumps work in old houses?', 'https://homeheat.example/old-houses'),
    tab(2, 'Inbox (6) - Fernmail', 'https://fernmail.example/inbox'),
    tab(
      3,
      'Boiler upgrade grant: who can apply and how much you get',
      'https://grants.example/boiler-upgrade',
    ),
    tab(4, 'My terrace one year on: bills, noise, regrets', 'https://diyforum.example/t/88213'),
    tab(5, 'Train times: Leeds to York', 'https://trains.example/leeds/york'),
    tab(6, 'Radiator size calculator', 'https://plumbcalc.example/radiators?room=lounge'),
    tab(
      7,
      'Air source or ground source: costs compared',
      'https://greenhome.example/air-vs-ground',
    ),
    tab(8, 'Easy weeknight dal', 'https://suppers.example/weeknight-dal'),
    tab(9, 'Find an approved heat pump installer', 'https://installers.example/search?near=LS6'),
    tab(10, 'Will insulating first save me money?', 'https://greenhome.example/insulate-first'),
  ],
  // Insulation is part of the same question, but a group of its own would be fair, so isn't scored.
  expect: { together: [[1, 3, 4, 6, 7, 9]], apart: [[1, 5]], ungrouped: [2, 5, 8] },
};
