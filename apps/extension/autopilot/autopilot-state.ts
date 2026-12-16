import { pauseEnd, type PauseChoice, type PauseEnd } from './pause-end';

export const MIN_MINUTES = 5;
export const MAX_MINUTES = 24 * 60;

const DEFAULT_MINUTES = 60;
const MINUTE_MS = 60_000;
/** The longest wait after turning on, resuming, starting the browser or waking the computer. */
const FRESH_WAIT_MINUTES = 30;
/** A run later than this was missed, because Chrome was closed or the computer was asleep. */
const MISSED_AFTER_MS = 5 * MINUTE_MS;

/** Whether Autopilot is on, and when it does something next. */
export type AutopilotState = {
  isOn: boolean;
  everyMinutes: number;
  /** When the next run is due, in milliseconds since the epoch. */
  nextRunAt?: number;
  /** Left out when not paused. */
  pausedUntil?: PauseEnd;
};

/** Where the state is kept. Reads are `unknown` because stored data can be old or damaged. */
export type AutopilotStateStore = {
  get(): Promise<unknown>;
  set(state: AutopilotState): Promise<void>;
  /** Runs changes one at a time, including changes from other pages and the service worker. */
  inTurn<T>(change: () => Promise<T>): Promise<T>;
};

/** The saved state. Everything fails if it can't be read, so nothing runs without it. */
export type SavedAutopilotState = {
  load(): Promise<AutopilotState>;
  turnOn(now: number): Promise<void>;
  turnOff(): Promise<void>;
  setEveryMinutes(minutes: number, now: number): Promise<void>;
  pause(choice: PauseChoice, now: number): Promise<void>;
  resume(now: number): Promise<void>;
  /** Pauses until resumed, or resumes if it is paused. */
  togglePause(now: number): Promise<void>;
  /** Puts the next run a whole interval away. */
  postpone(now: number): Promise<void>;
  /**
   * Ends a pause whose time is up, and says if a run is due. The run after it is saved first, so
   * a run that crashes isn't repeated. Set `hasJustStarted` for the first call in a browser session.
   */
  advance(
    now: number,
    options?: { hasJustStarted?: boolean },
  ): Promise<{ state: AutopilotState; isRunDue: boolean }>;
};

/** Creates the saved state on top of a store. */
export function createAutopilotState(store: AutopilotStateStore): SavedAutopilotState {
  const load = async () => parseState(await store.get());

  const change = (edit: (state: AutopilotState) => AutopilotState): Promise<void> =>
    store.inTurn(async () => {
      const before = await load();
      const after = edit(before);
      if (after !== before) await store.set(after);
    });
  const changeIfOn = (edit: (state: AutopilotState) => AutopilotState) =>
    change((state) => (state.isOn ? edit(state) : state));

  const pause = (choice: PauseChoice, now: number) =>
    changeIfOn((state) => ({ ...state, pausedUntil: pauseEnd(choice, now) }));

  return {
    load,
    turnOn: (now) => change((state) => startAfresh({ ...state, isOn: true }, now)),
    turnOff: () => change(({ everyMinutes }) => ({ isOn: false, everyMinutes })),
    setEveryMinutes: (everyMinutes, now) =>
      change((state) => {
        const changed = { ...state, everyMinutes };
        return state.isOn && !state.pausedUntil ? startAfresh(changed, now) : changed;
      }),
    pause,
    resume: (now) => changeIfOn((state) => startAfresh(state, now)),
    togglePause: (now) =>
      changeIfOn((state) =>
        isPaused(state, now)
          ? startAfresh(state, now)
          : { ...state, pausedUntil: pauseEnd('until-resumed', now) },
      ),
    postpone: (now) =>
      changeIfOn((state) => ({ ...state, nextRunAt: now + state.everyMinutes * MINUTE_MS })),

    advance: (now, { hasJustStarted = false } = {}) =>
      store.inTurn(async () => {
        const before = await load();
        const { state, isRunDue } = nextStep(before, now, hasJustStarted);
        if (state !== before) await store.set(state);
        return { state, isRunDue };
      }),
  };
}

/** When the first run would be, if Autopilot was turned on or started waiting again now. */
export function firstRunAt(everyMinutes: number, now: number): number {
  return now + Math.min(everyMinutes, FRESH_WAIT_MINUTES) * MINUTE_MS;
}

/** Whether Autopilot may act: turned on, and not paused. */
export function isActive(state: AutopilotState, now: number): boolean {
  return state.isOn && !isPaused(state, now);
}

/** Whether Autopilot is on, but paused. */
export function isPaused({ isOn, pausedUntil }: AutopilotState, now: number): boolean {
  if (!isOn || pausedUntil === undefined) return false;
  return pausedUntil === 'until-resumed' || now < pausedUntil;
}

/** When to wake up next: for a run or the end of a pause. Undefined if there is nothing to do. */
export function nextAlarmAt({ isOn, nextRunAt, pausedUntil }: AutopilotState): number | undefined {
  if (!isOn || pausedUntil === 'until-resumed') return undefined;
  return pausedUntil ?? nextRunAt;
}

function nextStep(
  state: AutopilotState,
  now: number,
  hasJustStarted: boolean,
): { state: AutopilotState; isRunDue: boolean } {
  const { everyMinutes, nextRunAt, pausedUntil } = state;
  const wait = (next: AutopilotState) => ({ state: next, isRunDue: false });
  if (!isActive(state, now)) return wait(state);

  const intervalMs = everyMinutes * MINUTE_MS;
  const isPauseOver = pausedUntil !== undefined;
  // More than an interval away means the clock was changed, or the saved time is damaged.
  const isUnusable = nextRunAt === undefined || nextRunAt - now > intervalMs;
  if (isPauseOver || isUnusable || now - nextRunAt > MISSED_AFTER_MS) {
    return wait(startAfresh(state, now));
  }
  if (hasJustStarted) {
    const earliest = firstRunAt(everyMinutes, now);
    return wait(nextRunAt < earliest ? { ...state, nextRunAt: earliest } : state);
  }
  if (now < nextRunAt) return wait(state);
  return { state: { ...state, nextRunAt: now + intervalMs }, isRunDue: true };
}

function startAfresh({ isOn, everyMinutes }: AutopilotState, now: number): AutopilotState {
  return { isOn, everyMinutes, nextRunAt: firstRunAt(everyMinutes, now) };
}

// Damaged parts always lead to doing less: off, still paused, or a fresh wait.
function parseState(stored: unknown): AutopilotState {
  const { isOn, everyMinutes, nextRunAt, pausedUntil }: Record<string, unknown> =
    typeof stored === 'object' && stored !== null ? { ...stored } : {};
  const minutes = isInterval(everyMinutes) ? everyMinutes : DEFAULT_MINUTES;
  if (isOn !== true) return { isOn: false, everyMinutes: minutes };
  return {
    isOn,
    everyMinutes: minutes,
    ...(Number.isFinite(nextRunAt) && { nextRunAt: Number(nextRunAt) }),
    ...(pausedUntil !== undefined && {
      pausedUntil: Number.isFinite(pausedUntil) ? Number(pausedUntil) : 'until-resumed',
    }),
  };
}

function isInterval(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= MIN_MINUTES &&
    value <= MAX_MINUTES
  );
}
