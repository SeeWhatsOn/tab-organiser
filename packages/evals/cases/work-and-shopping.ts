import { tab, type GroupCase } from '../src/eval-case';

/** A work project and a shopping trip. The word "checkout" appears in both. */
export const workAndShopping: GroupCase = {
  kind: 'groups',
  name: 'Work project next to shopping',
  tabs: [
    tab(
      1,
      'Inbox (14) - sam@brightcart.example - Brightcart Mail',
      'https://mail.google.com/mail/u/0/#inbox',
      { pinned: true },
    ),
    tab(
      2,
      '[SHOP-482] Checkout: address form loses postcode - Jira',
      'https://brightcart.atlassian.net/browse/SHOP-482',
    ),
    tab(
      3,
      'Checkout redesign v3 – Figma',
      'https://www.figma.com/design/k3yExAmple/Checkout-redesign-v3?node-id=112-408&t=aBcD',
    ),
    tab(
      4,
      "Nike Pegasus 42 Men's Road Running Shoes. Nike UK",
      'https://www.nike.com/gb/t/pegasus-42-road-running-shoes-ExAmPl',
    ),
    tab(
      5,
      'fix(checkout): keep postcode on back by priya-dev · Pull Request #1207 · brightcart/web',
      'https://github.com/brightcart/web/pull/1207/files',
    ),
    tab(
      6,
      'Checkout | Runners Need',
      'https://www.runnersneed.com/checkout/basket?utm_source=email&utm_campaign=dec_sale',
    ),
    tab(
      7,
      'Best running shoes 2026: tested by our experts',
      'https://www.runnersworld.com/uk/gear/shoes/best-running-shoes/',
    ),
    tab(
      8,
      'Checkout redesign - launch plan - Google Docs',
      'https://docs.google.com/document/d/1ExAmPlEdOcId/edit#heading=h.x1',
    ),
    tab(9, 'lofi beats to focus to - YouTube', 'https://www.youtube.com/watch?v=l0f1ExAmpLe', {
      audible: true,
    }),
    tab(
      10,
      'Brooks Ghost 18 vs Nike Pegasus 42 : r/RunningShoeGeeks',
      'https://www.reddit.com/r/RunningShoeGeeks/comments/1xyz9ab/ghost_18_vs_pegasus_42/',
    ),
    tab(
      11,
      'Bin collection days | Northfield Council',
      'https://www.northfield.example/bins?postcode=NF1+2AB',
    ),
    tab(
      12,
      'Checkout funnel - Last 28 days - Analytics',
      'https://analytics.google.com/analytics/web/#/p123456789/reports/explorer',
    ),
  ],
  // Mail could go with work, so it isn't scored.
  expect: {
    together: [
      [2, 5],
      [3, 8],
      [4, 7, 10],
    ],
    apart: [
      [2, 6],
      [3, 4],
      [8, 7],
    ],
    ungrouped: [9, 11],
  },
};
