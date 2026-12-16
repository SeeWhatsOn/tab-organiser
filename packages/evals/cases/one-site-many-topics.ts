import { tab, type GroupCase } from '../src/eval-case';

/** Sharing a site means nothing here: three topics, each spread over the same three sites. */
export const oneSiteManyTopics: GroupCase = {
  kind: 'groups',
  name: 'Same sites, different topics',
  tabs: [
    tab(
      1,
      'Sourdough starter day 5: bubbles but no rise - YouTube',
      'https://www.youtube.com/watch?v=s0urd0ugh5',
    ),
    tab(2, 'How to repot a monstera - YouTube', 'https://www.youtube.com/watch?v=m0nst3raPt'),
    tab(
      3,
      'Learn Spanish past tense in 10 minutes - YouTube',
      'https://www.youtube.com/watch?v=3spanPast0',
    ),
    tab(
      4,
      'Dense crumb every time, what am I doing wrong? : r/Breadit',
      'https://www.reddit.com/r/Breadit/comments/1br3ad/dense_crumb_every_time/',
    ),
    tab(
      5,
      'Yellow leaves on my peace lily : r/houseplants',
      'https://www.reddit.com/r/houseplants/comments/1pl4nt/yellow_leaves_on_my_peace_lily/',
    ),
    tab(
      6,
      'Ser vs estar finally clicked for me : r/learnspanish',
      'https://www.reddit.com/r/learnspanish/comments/1s3r/ser_vs_estar_finally_clicked/',
    ),
    tab(
      7,
      'Amazon.co.uk: banneton proofing basket',
      'https://www.amazon.co.uk/s?k=banneton+proofing+basket',
    ),
    tab(
      8,
      'Amazon.co.uk: self watering plant pots',
      'https://www.amazon.co.uk/s?k=self+watering+plant+pots',
    ),
    tab(
      9,
      'Amazon.co.uk: Spanish graded readers A2',
      'https://www.amazon.co.uk/s?k=spanish+graded+readers+a2',
    ),
    tab(
      10,
      'Amazon.co.uk: AA batteries 24 pack',
      'https://www.amazon.co.uk/s?k=aa+batteries+24+pack',
    ),
  ],
  expect: {
    together: [
      [1, 4, 7],
      [2, 5, 8],
      [3, 6, 9],
    ],
    apart: [
      [1, 2, 3],
      [4, 5, 6],
      [7, 8, 9],
    ],
    ungrouped: [10],
  },
};
