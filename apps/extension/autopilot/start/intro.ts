import type { SharedValue } from '../../saved-values/saved-value';

/** How far the user has got with Autopilot. A part that is missing doesn't apply to them. */
export type IntroState = {
  /** The one offer to people who had the extension before Autopilot was on by default. */
  offer?: 'pending' | 'answered';
  /** The first run only groups tabs. Missing if they used Autopilot before that existed. */
  firstRun?: 'pending' | 'done';
  /** The notice that unsent text can be lost. */
  notice?: 'pending' | 'seen';
};

/** The saved state of the offer, the first run and the notice. */
export type Intro = {
  /** Fails if it is damaged, so a first run can't do more than it should. */
  load(): Promise<IntroState>;
  /** Makes the offer, unless the user has had it or started with Autopilot on. */
  offerOnce(): Promise<void>;
  answerOffer(): Promise<void>;
  /** Call before turning Autopilot or a new step on. Sets up the first run and the notice, once. */
  start(): Promise<void>;
  finishFirstRun(): Promise<void>;
  dismissNotice(): Promise<void>;
};

/** Creates it on top of a store. */
export function createIntro(store: SharedValue<IntroState>): Intro {
  async function load(): Promise<IntroState> {
    const state = parseIntro(await store.get());
    if (!state) {
      throw new Error(
        'Autopilot’s saved start is damaged. Turn Autopilot off and on again in Settings.',
      );
    }
    return state;
  }
  const change = (part: IntroState) =>
    store.inTurn(async () => {
      await store.set({ ...(await load()), ...part });
    });

  return {
    load,
    offerOnce: () =>
      store.inTurn(async () => {
        if ((await store.get()) === undefined) await store.set({ offer: 'pending' });
      }),
    answerOffer: () => change({ offer: 'answered' }),
    start: () =>
      store.inTurn(async () => {
        const state = parseIntro(await store.get());
        if (state?.firstRun === 'done') return;
        const notice = state?.notice ?? 'pending';
        await store.set({ offer: 'answered', firstRun: 'pending', notice });
      }),
    finishFirstRun: () => change({ firstRun: 'done' }),
    dismissNotice: () => change({ notice: 'seen' }),
  };
}

/** What still waits for the user's answer: the offer, or the notice while Autopilot is on. */
export function introToShow(
  { offer, notice }: IntroState,
  isOn: boolean,
): 'offer' | 'notice' | undefined {
  if (offer === 'pending') return 'offer';
  return notice === 'pending' && isOn ? 'notice' : undefined;
}

function parseIntro(stored: unknown): IntroState | undefined {
  if (stored === undefined) return {};
  if (typeof stored !== 'object' || stored === null) return undefined;
  const { offer, firstRun, notice }: Record<string, unknown> = { ...stored };
  if (offer !== undefined && offer !== 'pending' && offer !== 'answered') return undefined;
  if (firstRun !== undefined && firstRun !== 'pending' && firstRun !== 'done') return undefined;
  if (notice !== undefined && notice !== 'pending' && notice !== 'seen') return undefined;
  return { ...(offer && { offer }), ...(firstRun && { firstRun }), ...(notice && { notice }) };
}
