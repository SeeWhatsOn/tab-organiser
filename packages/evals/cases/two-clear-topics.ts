import { tab, type GroupCase } from '../src/eval-case';

/** The easy one: two obvious pairs and a tab that fits neither. */
export const twoClearTopics: GroupCase = {
  kind: 'groups',
  name: 'Two clear topics',
  tabs: [
    tab(
      1,
      'Easy Vegetable Lasagne Recipe | Good Food',
      'https://www.bbcgoodfood.com/recipes/easy-vegetable-lasagne',
    ),
    tab(
      2,
      'How to fix a puncture - Cycling UK',
      'https://www.cyclinguk.org/article/how-to-fix-a-puncture',
    ),
    tab(
      3,
      'The best lasagne recipe, with step-by-step photos',
      'https://www.seriouseats.com/lasagne-bolognese-step-by-step',
    ),
    tab(
      4,
      'Bike inner tube size guide: which one do I need?',
      'https://www.example-bikes.co.uk/help/inner-tube-sizes',
    ),
    tab(
      5,
      'Book an appointment | Millbrook Dental',
      'https://millbrookdental.example/appointments/new?step=1',
    ),
  ],
  expect: {
    together: [
      [1, 3],
      [2, 4],
    ],
    apart: [[1, 2]],
    ungrouped: [5],
  },
};
