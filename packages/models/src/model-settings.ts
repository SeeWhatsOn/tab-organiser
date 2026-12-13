/** A server that speaks the OpenAI chat API, such as Ollama or LM Studio. */
export type LocalServerSettings = {
  provider: 'local-server';
  /** The API address, including its path, such as `http://localhost:11434/v1`. */
  baseUrl: string;
  model: string;
};

/** Which model to use. Cloud (#14) providers add their own variants. */
export type ModelSettings = { provider: 'chrome-nano' } | LocalServerSettings;
