import { tab, type GroupCase } from '../src/eval-case';

/** A normal day: a new puppy and a job application, opened bit by bit with other things between. */
export const onePageAtATime: GroupCase = {
  kind: 'groups',
  name: 'Two topics, opened bit by bit',
  tabs: [
    tab(
      1,
      'Bringing your puppy home: the first week',
      'https://www.example-vets.org/puppy/first-week',
    ),
    tab(2, 'Weather for Leeds this weekend', 'https://weather.example/leeds'),
    tab(3, 'How to write a cover letter that gets read', 'https://careers.example/cover-letter'),
    tab(4, 'Crate training: day and night schedule', 'https://dogforum.example/crate-training'),
    tab(5, 'Your basket | Corner Grocer', 'https://cornergrocer.example/basket'),
    tab(6, 'Project coordinator - Harbour Trust - Apply', 'https://harbourtrust.example/jobs/214'),
    tab(
      7,
      'When can dogs go outside after vaccinations?',
      'https://petadvice.example/vaccinations',
    ),
    tab(
      8,
      'Common interview questions and how to answer them',
      'https://careers.example/interviews',
    ),
    tab(9, 'Council tax: view your bill', 'https://leeds-council.example/tax/bill'),
    tab(10, 'Best chew toys for teething pups', 'https://goodbuys.example/chew-toys'),
  ],
  expect: {
    together: [
      [1, 4, 7, 10],
      [3, 6, 8],
    ],
    apart: [[1, 3]],
    ungrouped: [2, 5, 9],
  },
};
