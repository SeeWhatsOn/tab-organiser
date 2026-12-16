// This has its own entry in package.json, so packages that only need the type don't load providers.
/** Sends one prompt to a model and returns its reply as text. */
export type Ai = (prompt: string) => Promise<string>;
