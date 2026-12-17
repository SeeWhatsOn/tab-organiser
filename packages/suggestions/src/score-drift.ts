/** When an offer to go back is useful, by tab number. Tabs are numbered in the order they opened. */
export type DriftExpectation = {
  /** The first tab that has left the task. */
  startsAt: number;
  /** The last tab where an offer still helps. */
  offerBy: number;
};

/** Whether the offer came once, at a useful time. Nothing in between, because each offer interrupts. */
export type DriftScore = {
  score: 0 | 1;
  /** What went wrong, one plain-English line each. */
  misses: string[];
};

/** Scores the tabs at which an offer to go back was made, for a trail with one drift in it. */
export function scoreDrift(
  offeredAt: readonly number[],
  { startsAt, offerBy }: DriftExpectation,
): DriftScore {
  const [first] = offeredAt;
  if (first === undefined) return miss(`Made no offer. The drift starts at tab ${startsAt}`);
  if (offeredAt.length > 1) {
    const times = `${offeredAt.length} times for one drift`;
    return miss(`Offered ${times}, at tabs ${offeredAt.join(', ')}`);
  }
  if (first < startsAt) return miss(`Offered too early, at tab ${first}`);
  if (first > offerBy) return miss(`Offered too late, at tab ${first}`);
  return { score: 1, misses: [] };
}

function miss(line: string): DriftScore {
  return { score: 0, misses: [line] };
}
