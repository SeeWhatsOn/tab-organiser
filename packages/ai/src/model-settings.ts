/** A server that speaks the OpenAI chat API, such as Ollama or LM Studio. */
export type LocalServerSettings = {
  provider: 'local-server';
  /** The API address, including its path, such as `http://localhost:11434/v1`. */
  baseUrl: string;
  model: string;
};

/** A company whose models run on its own servers, paid for with the user's key. */
export type CloudProvider = 'openai' | 'anthropic';

/** A cloud model. Tab titles and URLs leave this computer, so warn before saving this. */
export type CloudSettings = {
  provider: CloudProvider;
  /** The user's own key. Empty once they delete it. Never log it or put it in a message. */
  apiKey: string;
  model: string;
};

/** Which model to use. */
export type ModelSettings = { provider: 'chrome-nano' } | LocalServerSettings | CloudSettings;
