// This has its own entry in package.json, so packages that use it don't load the providers.
/**
 * Says how alike every two texts are, from 0 (nothing shared) to 1 (the same). A model that turns
 * texts into embeddings could replace it, which is why it gives a promise.
 */
export type CompareTexts = (texts: string[]) => Promise<number[][]>;

/** Words that say nothing about the subject. */
const COMMON_WORDS = new Set(
  (
    'about after all and any are best but can com does easy find for free from get guide have help ' +
    'here home how html http https into its just more most new not now off one org our out over ' +
    'page per review see should some that the their them then there these this today top use uses ' +
    'using view was way what when where which who why will with www you your'
  ).split(' '),
);

/**
 * Compares texts by the words they share. Runs at once on this computer, with no model. A word in
 * few of the texts counts for more than one in many. It misses texts that say the same thing in
 * other words.
 */
export const compareTexts: CompareTexts = async (texts) => {
  const wordSets = texts.map(readWords);
  const textCounts = new Map<string, number>();
  for (const word of wordSets.flatMap((words) => [...words])) {
    textCounts.set(word, (textCounts.get(word) ?? 0) + 1);
  }
  const weigh = (words: Iterable<string>) =>
    [...words].reduce(
      (sum, word) => sum + Math.log(1 + texts.length / (textCounts.get(word) ?? 1)) ** 2,
      0,
    );
  const weights = wordSets.map(weigh);

  return wordSets.map((words, i) =>
    wordSets.map((others, j) => {
      const shared = weigh([...words].filter((word) => others.has(word)));
      return shared === 0 ? 0 : shared / Math.sqrt((weights[i] ?? 1) * (weights[j] ?? 1));
    }),
  );
};

function readWords(text: string): Set<string> {
  const words = text.toLowerCase().split(/[^\p{L}\p{N}]+/u);
  return new Set(
    words
      .filter((word) => word.length > 2 && !/\d/.test(word) && !COMMON_WORDS.has(word))
      .map(withoutEnding),
  );
}

/** Makes "recipes" match "recipe", and "running" match "runs". Good enough for English. */
function withoutEnding(word: string): string {
  return word.length > 4 ? word.replace(/(ing|ies|es|s|ed)$/, '') : word;
}
