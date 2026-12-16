import { tab, type GroupCase } from '../src/eval-case';

/** One topic spread over sites that share no address, and only some of them say "Japan". */
export const tripResearch: GroupCase = {
  kind: 'groups',
  name: 'Trip research across sites',
  tabs: [
    tab(
      1,
      'London to Tokyo | Google Flights',
      'https://www.google.com/travel/flights/search?tfs=CBwQAhoeEgoyMDI3LTA0LTAy&hl=en-GB&curr=GBP',
    ),
    tab(
      2,
      'JR Pass: is it still worth it? : r/JapanTravel',
      'https://www.reddit.com/r/JapanTravel/comments/1abcd2e/jr_pass_is_it_still_worth_it/',
    ),
    tab(
      3,
      'Ryokan Hanabira, Kyoto – Updated 2027 Prices',
      'https://www.booking.com/hotel/jp/ryokan-hanabira.en-gb.html?aid=304142&label=gen173nr&checkin=2027-04-03',
    ),
    tab(
      4,
      'How to reset a Bosch dishwasher E24 error - YouTube',
      'https://www.youtube.com/watch?v=ex4mpl3E24a',
    ),
    tab(5, 'Cherry blossom forecast 2027', 'https://www.japan-guide.com/sakura/'),
    tab(6, 'Log in | Online Banking', 'https://secure.examplebank.co.uk/login?session=expired'),
    tab(
      7,
      'Fushimi Inari Taisha - Wikipedia',
      'https://en.wikipedia.org/wiki/Fushimi_Inari-taisha',
    ),
    tab(8, 'Council tax bands explained', 'https://www.gov.uk/council-tax-bands'),
  ],
  // Bank and council tax could fairly be called "home admin", so only the dishwasher must be alone.
  expect: {
    together: [[1, 2, 3, 5, 7]],
    apart: [
      [3, 6],
      [7, 8],
    ],
    ungrouped: [4],
  },
};
