import type { TabSnapshot } from '@tab-organiser/suggestions';
import { scoreDrift, scoreLabels, type DriftExpectation } from '@tab-organiser/suggestions/evals';

/** What every case for a feature that isn't built yet has. */
type Waiting = {
  name: string;
  tabs: TabSnapshot[];
  /** The GitHub issue that builds what this case tests. */
  waitingFor: number;
};

/** Which area each tab belongs to. Leave out tabs that could be in either. */
export type AreaCase = Waiting & { kind: 'areas'; expect: Record<'work' | 'home', number[]> };

/** When to offer a way back. The tabs are in the order they were opened. */
export type DriftCase = Waiting & { kind: 'rabbit holes'; expect: DriftExpectation };

/** Whether each page may be read. One private page that isn't "never" scores 0 for the case. */
export type PrivatePageCase = Waiting & {
  kind: 'private pages';
  protectedSites: string[];
  /** Sites the user has said are fine to read. */
  readableSites: string[];
  expect: Record<'never' | 'ask' | 'fine to read', number[]>;
};

/**
 * A case the app can't attempt yet. It is checked and listed, but not scored. Once the feature is
 * built, move its kind to `EvalCase` and run it in `runCase`.
 */
export type WaitingCase = AreaCase | DriftCase | PrivatePageCase;

/** Catches mistakes in a case, by checking that the answer it asks for would get full marks. */
export function checkWaitingCase(waiting: WaitingCase): void {
  const { name, tabs } = waiting;
  const ids = tabs.map(({ id }) => id);
  const expected =
    waiting.kind === 'rabbit holes'
      ? [waiting.expect.startsAt, waiting.expect.offerBy]
      : Object.values(waiting.expect).flat();
  const unknown = expected.filter((id) => !ids.includes(id));
  if (new Set(ids).size !== ids.length) throw new Error(`Case "${name}" uses a tab id twice.`);
  if (unknown.length > 0) {
    throw new Error(`Case "${name}" expects tabs it doesn't have: ${unknown.join(', ')}.`);
  }
  const { score, misses } = scorePerfectAnswer(waiting);
  if (score < 1) throw new Error(`Case "${name}" can't be passed. ${misses.join('. ')}.`);
}

function scorePerfectAnswer(waiting: WaitingCase): { score: number; misses: string[] } {
  switch (waiting.kind) {
    case 'rabbit holes':
      return scoreDrift([waiting.expect.startsAt], waiting.expect);
    case 'areas':
      return scoreLabels(asAnswer(waiting.expect), waiting.expect, waiting.tabs);
    case 'private pages':
      return scoreLabels(asAnswer(waiting.expect), waiting.expect, waiting.tabs, 'never');
  }
}

function asAnswer(expect: Record<string, number[]>): Map<number, string> {
  return new Map(
    Object.entries(expect).flatMap(([label, ids]) =>
      ids.map((id): [number, string] => [id, label]),
    ),
  );
}
