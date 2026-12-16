import { tab, type GroupCase } from '../src/eval-case';

/** "Python" is a language, a snake and a comedy group. "Java" is a language and an island. */
export const sameWordsDifferentMeanings: GroupCase = {
  kind: 'groups',
  name: 'Same words, different meanings',
  tabs: [
    tab(
      1,
      'Sorting Techniques — Python 3.14 documentation',
      'https://docs.python.org/3/howto/sorting.html',
    ),
    tab(2, 'Ball Python Care Sheet | ReptiFiles', 'https://reptifiles.com/ball-python-care/'),
    tab(3, 'Java, Indonesia: 10 best things to do', 'https://www.lonelyplanet.com/indonesia/java'),
    tab(
      4,
      'python - How do I sort a dictionary by value? - Stack Overflow',
      'https://stackoverflow.com/questions/613183/how-do-i-sort-a-dictionary-by-value',
    ),
    tab(
      5,
      "Python won't eat for 3 weeks, normal? : r/snakes",
      'https://www.reddit.com/r/snakes/comments/1qwe3rt/python_wont_eat_for_3_weeks_normal/',
    ),
    tab(
      6,
      'Yogyakarta to Mount Bromo by train - prices & times',
      'https://www.seat61.com/indonesia-trains.htm',
    ),
    tab(
      7,
      'Collections (Java SE 25 & JDK 25)',
      'https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/Collections.html',
    ),
    tab(
      8,
      'Monty Python - Dead Parrot sketch - YouTube',
      'https://www.youtube.com/watch?v=d3adP4rr0t',
    ),
    tab(
      9,
      'Reptile heat mats and thermostats | Exotic Pet Supplies',
      'https://www.exoticpets.example/collections/heat-mats?sort_by=price-ascending',
    ),
    tab(
      10,
      'Borobudur sunrise tour 2027 - Tickets',
      'https://www.getyourguide.com/borobudur-l3421/sunrise-tour-t56789/',
    ),
    tab(11, 'Compare mobile phone contracts | Uswitch', 'https://www.uswitch.com/mobiles/compare/'),
  ],
  // Python and Java code may share a "Programming" group or not. Both are fine.
  expect: {
    together: [
      [1, 4],
      [2, 5, 9],
      [3, 6, 10],
    ],
    apart: [
      [1, 2],
      [4, 5],
      [3, 7],
      [2, 8],
      [4, 8],
    ],
    ungrouped: [11],
  },
};
