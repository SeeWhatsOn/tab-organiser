import { tab, type GroupCase } from '../src/eval-case';

/** Home life: a pet, a job hunt and a film night, next to errands that belong to nothing. */
export const eveningBrowsing: GroupCase = {
  kind: 'groups',
  name: 'Evening browsing at home',
  tabs: [
    tab(
      1,
      'Why does my cat knead me? | Purrfect Vets',
      'https://www.purrfectvets.example/blog/kneading',
    ),
    tab(
      2,
      'Junior data analyst jobs in Leeds | Jobfinder',
      'https://www.jobfinder.example/search?what=data+analyst&where=leeds',
    ),
    tab(
      3,
      'Paddington 4 review: marmalade magic',
      'https://www.filmdiary.example/reviews/paddington-4',
    ),
    tab(
      4,
      'Kitten vaccination schedule UK',
      'https://www.petcharity.example/advice/vaccinations-kittens',
    ),
    tab(
      5,
      'How to write a CV with no experience',
      'https://www.careersadvice.example/cv/no-experience',
    ),
    tab(
      6,
      'Odeon Leeds-Bradford: book tickets',
      'https://www.odeon.example/cinemas/leeds-bradford/booking?film=8841',
    ),
    tab(
      7,
      'Parcel tracking - your delivery is on its way',
      'https://track.parcels.example/t/JD0002219873',
    ),
    tab(
      8,
      'Best litter trays for small flats : r/CatAdvice',
      'https://www.reddit.com/r/CatAdvice/comments/1tr4y/best_litter_trays/',
    ),
    tab(
      9,
      '30 interview questions analysts get asked - YouTube',
      'https://www.youtube.com/watch?v=1nt3rv13wQs',
    ),
    tab(
      10,
      'What to watch this weekend: new in cinemas',
      'https://www.weekendguide.example/culture/new-films',
    ),
    tab(11, 'Check your state pension forecast', 'https://www.gov.uk/check-state-pension'),
  ],
  expect: {
    together: [
      [1, 4, 8],
      [2, 5, 9],
      [3, 6, 10],
    ],
    apart: [
      [2, 6],
      [8, 9],
    ],
    ungrouped: [7, 11],
  },
};
