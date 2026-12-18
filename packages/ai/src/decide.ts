// Clef answers typed questions on Ollama's own endpoint, which the AI SDK doesn't cover. This is the
// one model call that uses `fetch` directly.
import { noAnswer } from './ai-function';

/** A decision model on a local server, such as Clef Flash in Ollama. Never a cloud address. */
export type DecisionSettings = {
  /** The API address, including its path, such as `http://localhost:11434/v1`. */
  baseUrl: string;
  model: string;
};

/** Pick one of 2 to 26 named options. */
export type ChoiceQuestion = {
  type: 'choice';
  instructions: string;
  criteria: Readonly<Record<string, string>>;
};

/** Yes or no. */
export type NoulQuestion = { type: 'noul'; instructions: string };

/** One typed question. */
export type Question = ChoiceQuestion | NoulQuestion;

/** The option picked, how likely each was, and how sure the model is overall (0 to 1). */
export type ChoiceAnswer = {
  type: 'choice';
  choice: string;
  probabilities: Record<string, number>;
  confidence: number;
};

/** How likely the answer is yes, from 0 to 1. */
export type NoulAnswer = { type: 'noul'; noul: number };

/** The answer to each question, by the question's key. */
export type Answers<Q extends Record<string, Question>> = {
  [K in keyof Q]: Q[K] extends ChoiceQuestion ? ChoiceAnswer : NoulAnswer;
};

/** Asks a decision model typed questions about one situation. Knows nothing about tabs. */
export type Decide = <Q extends Record<string, Question>>(
  state: string,
  questions: Q,
) => Promise<Answers<Q>>;

/** Clef answers in under a second, so a long wait means something is wrong. */
const DEFAULT_LIMIT = { waitMs: 30_000 };

/**
 * Turns the settings into a `decide` function. It fails with a message that says what to fix if
 * Ollama or the model isn't there, and gives up after a time limit. It never asks twice.
 */
export function createDecide(
  { baseUrl, model }: DecisionSettings,
  extensionOrigin: string,
  fetchFn: typeof fetch = fetch,
  { waitMs } = DEFAULT_LIMIT,
): Decide {
  return async (state, questions) => {
    const request = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    // Not only the abort, because a stalled request may not react to it.
    const limit = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        reject(noAnswer({ mayRetry: false }));
        request.abort();
      }, waitMs);
    });
    async function ask(): Promise<Answers<typeof questions>> {
      const reply = await fetchFn(`${baseUrl}/systemone`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ model, state, questions }),
        signal: request.signal,
      }).catch(() => {
        throw new Error(
          `Can't reach ${baseUrl}. Check that Ollama is running, and that Chrome still lets Tab Overdrive reach it.`,
        );
      });
      if (!reply.ok) throw new Error(await problemOf(reply));
      const answers = readAnswers(await reply.json().catch(() => undefined), questions);
      if (!answers) throw new Error("The decision model's answer couldn't be read.");
      return answers;
    }
    try {
      return await Promise.race([ask(), limit]);
    } finally {
      clearTimeout(timer);
    }
  };

  async function problemOf(reply: Response): Promise<string> {
    if (reply.status === 403) {
      return `Ollama is blocking this extension. Set OLLAMA_ORIGINS to ${extensionOrigin} and restart Ollama.`;
    }
    if (reply.status === 404)
      return `Ollama doesn't have the model "${model}". Run: ollama pull ${model}`;
    // Ollama's own wording is safe to read but not to show: it can be long and technical.
    const text = await reply.text().catch(() => '');
    if (text.includes('does not support decision')) {
      return `The model "${model}" can't answer decision questions. Choose Clef Flash under "Sorting tabs into tasks" in Settings.`;
    }
    return `The decision model on ${baseUrl} has a problem (error ${reply.status}).`;
  }
}

function readAnswers<Q extends Record<string, Question>>(
  body: unknown,
  questions: Q,
): Answers<Q> | undefined {
  if (!isRecord(body) || !isRecord(body.answers)) return undefined;
  const { answers } = body;
  const read: Record<string, ChoiceAnswer | NoulAnswer> = {};
  for (const [key, question] of Object.entries(questions)) {
    const answer =
      question.type === 'choice'
        ? readChoice(answers[key], question.criteria)
        : readNoul(answers[key]);
    if (!answer) return undefined;
    read[key] = answer;
  }
  return read as Answers<Q>;
}

function readChoice(
  value: unknown,
  criteria: ChoiceQuestion['criteria'],
): ChoiceAnswer | undefined {
  if (!isRecord(value) || value.type !== 'choice' || typeof value.choice !== 'string')
    return undefined;
  const { choice, probabilities, confidence } = value;
  if (!Object.hasOwn(criteria, choice)) return undefined;
  if (!isRecord(probabilities) || !isProbability(confidence)) return undefined;
  const entries = Object.entries(probabilities);
  if (!entries.every(([, each]) => isProbability(each))) return undefined;
  return {
    type: 'choice',
    choice,
    probabilities: Object.fromEntries(entries) as Record<string, number>,
    confidence,
  };
}

function readNoul(value: unknown): NoulAnswer | undefined {
  if (!isRecord(value) || value.type !== 'noul' || !isProbability(value.noul)) return undefined;
  return { type: 'noul', noul: value.noul };
}

function isProbability(value: unknown): value is number {
  return typeof value === 'number' && value >= 0 && value <= 1;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}
