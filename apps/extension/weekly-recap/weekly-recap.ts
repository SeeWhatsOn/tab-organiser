import type { SavedValue } from '../tab-budget/saved-value';
import { weekBefore, weekOf } from './week';

/** What was counted in one week. Only numbers, never pages. */
export type WeekCounts = { parked: number; restored: number; slept: number; peakTabs: number };

/** The recap of one finished week. */
export type Recap = WeekCounts & {
  /** The date of the week's Monday, such as "2026-10-05". */
  week: string;
  /** When counting began, if that was part way through the week. */
  from?: number;
};

/** A saved value that several pages and the service worker can change safely. */
export type SharedValue = SavedValue & {
  /** Runs changes one at a time, including changes from other pages and the service worker. */
  inTurn<T>(change: () => Promise<T>): Promise<T>;
};

/** Counts what happens to tabs, for a recap of last week. Keeps two weeks at most. */
export type WeeklyRecap = {
  recordParked(count: number, now: number): Promise<void>;
  recordRestored(count: number, now: number): Promise<void>;
  recordSlept(count: number, now: number): Promise<void>;
  /** Notes how many tabs are open. The highest number of the week is kept. */
  recordPeak(openTabs: number, now: number): Promise<void>;
  /** Last week's recap. Undefined if it was dismissed, or there is nothing to tell. */
  toShow(now: number): Promise<Recap | undefined>;
  /** Deletes that week's counts, so its recap doesn't show again. */
  dismiss(week: string): Promise<void>;
  isOn(): Promise<boolean>;
  /** Turning it off also stops counting and deletes the counts. */
  turn(isOn: boolean, now: number): Promise<void>;
};

type RecapState = {
  isOn: boolean;
  countingSince?: number;
  weeks: Record<string, WeekCounts>;
};

const NOTHING: WeekCounts = { parked: 0, restored: 0, slept: 0, peakTabs: 0 };

/** Creates the recap on top of a store. */
export function createWeeklyRecap(store: SharedValue): WeeklyRecap {
  const load = async () => parseState(await store.get());

  const change = (edit: (state: RecapState) => RecapState): Promise<void> =>
    store.inTurn(async () => {
      const before = await load();
      const after = edit(before);
      if (after !== before) await store.set(after.isOn ? after : { isOn: false });
    });

  const record = (now: number, edit: (counts: WeekCounts) => WeekCounts) =>
    change((state) => {
      if (!state.isOn) return state;
      const week = weekOf(now);
      const before = state.weeks[week] ?? NOTHING;
      const after = edit(before);
      if (after === before) return state;
      const kept = Object.entries(state.weeks).filter(([name]) => name === weekBefore(now));
      return {
        isOn: true,
        countingSince: state.countingSince ?? now,
        weeks: { ...Object.fromEntries(kept), [week]: after },
      };
    });

  const add = (kind: 'parked' | 'restored' | 'slept') => (count: number, now: number) =>
    record(now, (counts) => (count > 0 ? { ...counts, [kind]: counts[kind] + count } : counts));

  return {
    recordParked: add('parked'),
    recordRestored: add('restored'),
    recordSlept: add('slept'),
    recordPeak: (openTabs, now) =>
      record(now, (counts) =>
        openTabs > counts.peakTabs ? { ...counts, peakTabs: openTabs } : counts,
      ),

    async toShow(now) {
      const { isOn, countingSince, weeks } = await load();
      const week = weekBefore(now);
      const counts = weeks[week];
      if (!isOn || !counts) return undefined;
      // A peak alone is no news: those tabs may all still be open.
      if (counts.parked + counts.restored + counts.slept === 0) return undefined;
      const isPartWeek =
        countingSince !== undefined &&
        weekOf(countingSince) === week &&
        new Date(countingSince).getDay() !== 1;
      return { week, ...counts, ...(isPartWeek && { from: countingSince }) };
    },

    dismiss: (week) =>
      change((state) => {
        const { [week]: dismissed, ...weeks } = state.weeks;
        return dismissed ? { ...state, weeks } : state;
      }),

    isOn: async () => (await load()).isOn,

    turn: (isOn, now) =>
      change((state) =>
        state.isOn === isOn ? state : { isOn, weeks: {}, ...(isOn && { countingSince: now }) },
      ),
  };
}

// On until turned off. A damaged setting counts as off, as the user may have turned it off.
function parseState(stored: unknown): RecapState {
  if (stored === undefined) return { isOn: true, weeks: {} };
  const { isOn, countingSince, weeks } = fieldsOf(stored);
  if (isOn !== true) return { isOn: false, weeks: {} };
  return {
    isOn,
    ...(typeof countingSince === 'number' && { countingSince }),
    weeks: Object.fromEntries(
      Object.entries(fieldsOf(weeks)).map(([week, counts]) => [week, parseCounts(counts)]),
    ),
  };
}

function parseCounts(stored: unknown): WeekCounts {
  const { parked, restored, slept, peakTabs } = fieldsOf(stored);
  return {
    parked: parseCount(parked),
    restored: parseCount(restored),
    slept: parseCount(slept),
    peakTabs: parseCount(peakTabs),
  };
}

function parseCount(value: unknown): number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0 ? value : 0;
}

function fieldsOf(value: unknown): Record<string, unknown> {
  return typeof value === 'object' && value !== null ? { ...value } : {};
}
