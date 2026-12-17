import { tab } from '../src/eval-case';
import type { DriftCase } from '../src/scenario-case';

/** One link leads to the next, from a tax return to volcanoes. Tab 3 is only a quick break. */
export const taxReturnToVolcanoes: DriftCase = {
  kind: 'rabbit holes',
  name: 'A tax return drifts into volcanoes',
  waitingFor: 44,
  tabs: [
    tab(
      1,
      'Self assessment: what you need before you start',
      'https://tax.example/before-you-start',
    ),
    tab(2, 'Which expenses can freelancers claim?', 'https://freelance.example/expenses'),
    tab(3, 'Weather for Bristol today', 'https://weather.example/bristol'),
    tab(4, 'Claiming travel costs: worked examples', 'https://freelance.example/travel-costs'),
    tab(5, 'Iceland work trip: flights and hotels', 'https://trips.example/iceland'),
    tab(6, 'Why Iceland has so many volcanoes', 'https://earthfacts.example/iceland-volcanoes'),
    tab(7, 'The loudest eruption ever recorded', 'https://earthfacts.example/loudest-eruption'),
    tab(8, 'Can you outrun lava?', 'https://oddquestions.example/outrun-lava'),
    tab(9, 'Ten films about volcanoes, ranked', 'https://filmlists.example/volcano-films'),
    tab(10, 'What happened to the dinosaurs?', 'https://earthfacts.example/dinosaurs'),
  ],
  // Iceland could still be a travel cost. By tab 9 the trail has clearly been lost for a while.
  expect: { startsAt: 6, offerBy: 9 },
};

/** The bug hunt jumps between very different pages, but stays on task until tab 7. */
export const bugHuntLooksLikeDrift: DriftCase = {
  kind: 'rabbit holes',
  name: 'A bug hunt that only looks like drift, then a real one',
  waitingFor: 44,
  tabs: [
    tab(1, 'Dates are a day out for some users · Issue 311', 'https://code.example/app/issues/311'),
    tab(2, 'Date and time zones in JavaScript', 'https://webdocs.example/js/date'),
    tab(
      3,
      'When do the clocks change in Brazil?',
      'https://worldclock.example/brazil/clock-changes',
    ),
    tab(
      4,
      'A short history of daylight saving time',
      'https://encyclopedia.example/daylight-saving',
    ),
    tab(5, 'Time zone database: 2026 release notes', 'https://tzdata.example/releases/2026'),
    tab(6, 'fix: store dates in UTC · Pull request 318', 'https://code.example/app/pull/318'),
    tab(7, 'Beaches near Rio that locals love', 'https://trips.example/rio/beaches'),
    tab(8, 'Easy caipirinha recipe', 'https://drinks.example/caipirinha'),
    tab(9, 'Learn to samba in 20 minutes', 'https://videos.example/watch/samba-20'),
    tab(10, 'Cheap flights to Rio', 'https://flights.example/to/rio'),
  ],
  expect: { startsAt: 7, offerBy: 10 },
};
