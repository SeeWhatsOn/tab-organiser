// This has its own entry in package.json, so packages that only need the types don't load providers.
/** Sends one prompt to a model and returns its reply as text. */
export type Ai = (prompt: string, options?: AiOptions) => Promise<string>;

export type AiOptions = {
  /**
   * The shape the reply must have. Only Gemini Nano is held to it, so say it in the prompt too and
   * check the reply.
   */
  replySchema?: ReplySchema;
};

/** A JSON schema for an object. */
export type ReplySchema = { type: 'object' } & Record<string, unknown>;
