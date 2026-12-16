import { tab, type GroupCase } from '../src/eval-case';

/** A full window: four topics, sites used for more than one topic, vague titles and lone tabs. */
export const messyWindow: GroupCase = {
  kind: 'groups',
  name: 'Messy window of 25 tabs',
  tabs: [
    tab(
      1,
      'Calendar - Week of 14 December 2026',
      'https://calendar.google.com/calendar/u/0/r/week',
      { pinned: true },
    ),
    tab(
      2,
      'Induction vs gas hob: running costs compared - Which?',
      'https://www.which.co.uk/reviews/hobs/article/induction-vs-gas-aX1b2',
    ),
    tab(3, 'useEffect – React', 'https://react.dev/reference/react/useEffect'),
    tab(4, 'New Tab', 'chrome://newtab/'),
    tab(
      5,
      'Dinosaur party bag fillers - 60 ideas under £1',
      'https://www.partypieces.example/collections/dinosaur?page=2&ref=pinterest',
    ),
    tab(
      6,
      'DIY worktop fitting: what I wish I knew - YouTube',
      'https://www.youtube.com/watch?v=w0rkt0pEx1&t=312s',
    ),
    tab(
      7,
      'reactjs - Why is my effect running twice? - Stack Overflow',
      'https://stackoverflow.com/questions/72238175/why-useeffect-running-twice',
    ),
    tab(
      8,
      'Sign in',
      'https://login.example.com/oauth2/authorize?client_id=8f1c&redirect_uri=https%3A%2F%2Fapp.example.com',
    ),
    tab(
      9,
      'METOD kitchen planner - IKEA',
      'https://www.ikea.com/gb/en/planners/kitchen-planner/?dataset=METOD#/summary',
    ),
    tab(
      10,
      'T. rex birthday cake tutorial (no fondant!) - YouTube',
      'https://www.youtube.com/watch?v=tR3xc4k3Ex',
    ),
    tab(
      11,
      'Couch to 10K: 12 week plan PDF',
      'https://www.runplans.example/downloads/couch-to-10k.pdf',
    ),
    tab(12, 'localhost:5173', 'http://localhost:5173/dashboard?debug=1'),
    tab(
      13,
      'Shaker doors - sage green samples | Order basket (3)',
      'https://www.cupboarddoors.example/basket',
    ),
    tab(
      14,
      "Hire Elm Road Community Hall - children's parties",
      'https://www.elmroadhall.example/hire/childrens-parties',
    ),
    tab(
      15,
      'Half marathon training: how to avoid shin splints',
      'https://www.nhs.example/live-well/running/shin-splints',
    ),
    tab(
      16,
      'Warning: Maximum update depth exceeded · Issue #18178 · facebook/react',
      'https://github.com/facebook/react/issues/18178',
    ),
    tab(17, 'Who was Ada Lovelace? - Wikipedia', 'https://en.wikipedia.org/wiki/Ada_Lovelace'),
    tab(
      18,
      'Quotes for a small galley kitchen, am I being ripped off? : r/DIYUK',
      'https://www.reddit.com/r/DIYUK/comments/1kitch9/quotes_for_a_small_galley_kitchen/',
    ),
    tab(
      19,
      'Free printable invitations: dino theme, age 6',
      'https://www.canva.com/templates/?query=dinosaur-birthday-invitation',
    ),
    tab(
      20,
      'Knee pain after long runs : r/firstmarathon',
      'https://www.reddit.com/r/firstmarathon/comments/1kn33zz/knee_pain_after_long_runs/',
    ),
    tab(21, 'Renew your passport online - GOV.UK', 'https://www.gov.uk/renew-adult-passport'),
    tab(
      22,
      'React DevTools - Chrome Web Store',
      'https://chromewebstore.google.com/detail/react-developer-tools/fmkadmapgofadopljbjfkapdkoienihi',
    ),
    tab(
      23,
      'Spring 10K – enter now | Riverside Runs',
      'https://www.riversideruns.example/events/spring-10k?entry=open',
    ),
    tab(24, '(untitled)', 'about:blank'),
    tab(
      25,
      'How to remove red wine from a wool carpet',
      'https://www.goodhousekeeping.com/uk/house-and-home/household-advice/wine-stains-wool/',
    ),
  ],
  // Not scored: calendar, sign in and localhost, which could belong with several topics.
  expect: {
    together: [
      [2, 9, 13, 18],
      [3, 7, 16],
      [5, 10, 19],
      [11, 15, 20],
    ],
    apart: [
      [6, 10],
      [18, 20],
      [7, 9],
      [14, 13],
      [3, 11],
    ],
    ungrouped: [4, 17, 21, 24, 25],
  },
};
