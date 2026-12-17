// This has its own entry in package.json, so packages that only need this don't load providers.
/**
 * Sends one prompt to a model and returns its reply as text. Fails with `noAnswer` if it takes too
 * long.
 */
export type Ai = (prompt: string, options?: AiOptions) => Promise<string>;

/** What a prompt can ask for besides its text. */
export type AiOptions = {
  /**
   * The shape the reply must have. Only Gemini Nano is held to it, so say it in the prompt too and
   * check the reply.
   */
  replySchema?: ReplySchema;
};

/** A JSON schema for an object. */
export type ReplySchema = { type: 'object' } & Record<string, unknown>;

/** The error for a request that got no answer in time. `mayRetry` if a new one could work. */
export function noAnswer({ mayRetry }: { mayRetry: boolean }): Error {
  return Object.assign(new Error('The AI took too long to answer.'), { mayRetry });
}

/** Whether it makes sense to send the prompt once more after this failure. */
export function canAskAgain(e: unknown): boolean {
  return e instanceof Error && 'mayRetry' in e && e.mayRetry === true;
}
