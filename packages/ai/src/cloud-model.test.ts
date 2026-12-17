import { describe, expect, it } from 'vitest';
import { promptCloudModel } from './cloud-model';
import type { CloudProvider, CloudSettings } from './model-settings';

const KEY = 'sk-made-up-0123456789abcdef';
const PROMPT = 'Group these made-up tabs';

const gpt: CloudSettings = { provider: 'openai', apiKey: KEY, model: 'gpt-6-luna' };
const claude: CloudSettings = { provider: 'anthropic', apiKey: KEY, model: 'claude-haiku-5-5' };

const OPENAI_REPLY = {
  id: 'resp_1',
  object: 'response',
  created_at: 1_797_000_000,
  status: 'completed',
  model: 'gpt-6-luna',
  output: [
    {
      type: 'message',
      id: 'msg_1',
      role: 'assistant',
      status: 'completed',
      content: [{ type: 'output_text', text: 'Hello', annotations: [] }],
    },
  ],
  usage: { input_tokens: 5, output_tokens: 1 },
};

function anthropicReply(stopReason: string, content: unknown[]) {
  return {
    id: 'msg_1',
    type: 'message',
    role: 'assistant',
    model: 'claude-haiku-5-5',
    content,
    stop_reason: stopReason,
    stop_sequence: null,
    usage: { input_tokens: 5, output_tokens: 1 },
  };
}

function fakeProvider(status: number, body: unknown) {
  const requests: Request[] = [];
  async function fetchFn(url: RequestInfo | URL, init?: RequestInit): Promise<Response> {
    requests.push(new Request(url, init));
    return new Response(JSON.stringify(body), {
      status,
      headers: { 'content-type': 'application/json' },
    });
  }
  return { fetchFn, requests };
}

async function offline(): Promise<Response> {
  throw new TypeError('Failed to fetch');
}

async function broken(): Promise<Response> {
  throw new TypeError(`Invalid header value: ${KEY}`);
}

/** Everything an error could show or log, including hidden details and causes. */
function everythingIn(error: unknown): string {
  if (!(error instanceof Error)) return String(error);
  const own = Object.getOwnPropertyNames(error).map((name) =>
    String(JSON.stringify((error as unknown as Record<string, unknown>)[name])),
  );
  return [error.message, ...own, error.cause ? everythingIn(error.cause) : ''].join('\n');
}

describe('a cancelled prompt', () => {
  it.each([gpt, claude])('stops the request to $provider', async (settings) => {
    const cancel = new AbortController();
    let wasStopped = false;
    const neverAnswers: typeof fetch = (_url, init) =>
      new Promise((_, reject) => {
        init?.signal?.addEventListener('abort', () => {
          wasStopped = true;
          reject(new DOMException('Aborted', 'AbortError'));
        });
      });
    const prompt = promptCloudModel(settings, PROMPT, neverAnswers, cancel.signal);
    setTimeout(() => cancel.abort(), 5);
    await expect(prompt).rejects.toThrow("couldn't be used");
    expect(wasStopped).toBe(true);
  });
});

describe('promptCloudModel', () => {
  it('sends the prompt to OpenAI, asks it not to store it, and returns the reply', async () => {
    const { fetchFn, requests } = fakeProvider(200, OPENAI_REPLY);
    expect(await promptCloudModel(gpt, PROMPT, fetchFn)).toBe('Hello');
    expect(requests.map(({ url }) => url)).toEqual(['https://api.openai.com/v1/responses']);
    expect(requests[0]?.headers.get('authorization')).toBe(`Bearer ${KEY}`);
    const body: unknown = await requests[0]?.json();
    expect(body).toMatchObject({ model: 'gpt-6-luna', store: false });
    expect(JSON.stringify(body)).toContain(PROMPT);
  });

  it('sends the prompt to Anthropic, with the browser header, and returns the reply', async () => {
    const reply = anthropicReply('end_turn', [{ type: 'text', text: 'Hello' }]);
    const { fetchFn, requests } = fakeProvider(200, reply);
    expect(await promptCloudModel(claude, PROMPT, fetchFn)).toBe('Hello');
    expect(requests.map(({ url }) => url)).toEqual(['https://api.anthropic.com/v1/messages']);
    const headers = requests[0]?.headers;
    expect(headers?.get('x-api-key')).toBe(KEY);
    expect(headers?.get('anthropic-dangerous-direct-browser-access')).toBe('true');
    const body: unknown = await requests[0]?.json();
    expect(body).toMatchObject({ model: 'claude-haiku-5-5' });
    // Current models reject this setting.
    expect(body).not.toHaveProperty('temperature');
    expect(JSON.stringify(body)).toContain(PROMPT);
  });

  it('sends nothing without a key', async () => {
    const { fetchFn, requests } = fakeProvider(200, OPENAI_REPLY);
    await expect(promptCloudModel({ ...gpt, apiKey: '' }, PROMPT, fetchFn)).rejects.toThrow(
      /OpenAI needs your API key/,
    );
    expect(requests).toEqual([]);
  });

  it('tries once, then explains a rate limit', async () => {
    const { fetchFn, requests } = fakeProvider(429, { error: { message: 'slow down' } });
    await expect(promptCloudModel(claude, PROMPT, fetchFn)).rejects.toThrow(/too many requests/);
    expect(requests).toHaveLength(1);
  });

  it('says so when the model declines', async () => {
    const { fetchFn } = fakeProvider(200, anthropicReply('refusal', []));
    await expect(promptCloudModel(claude, PROMPT, fetchFn)).rejects.toThrow(/declined/);
  });

  it('says it could not connect when nothing answers', async () => {
    await expect(promptCloudModel(gpt, PROMPT, offline)).rejects.toThrow(/Can't reach OpenAI/);
  });

  it('never repeats a key from an unexpected error', async () => {
    const error = await promptCloudModel(gpt, PROMPT, broken).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(Error);
    expect(everythingIn(error)).not.toContain('sk-');
  });

  it.each(
    (['openai', 'anthropic'] satisfies CloudProvider[]).flatMap((provider) =>
      [200, 400, 401, 403, 404, 429, 500].map((status) => [provider, status] as const),
    ),
  )('never repeats a key or prompt that %s echoes with status %i', async (provider, status) => {
    const message = `Incorrect API key provided: ${KEY}. ${PROMPT}`;
    const { fetchFn } = fakeProvider(status, { error: { type: KEY, code: KEY, message } });
    const settings: CloudSettings = { provider, apiKey: KEY, model: 'any' };
    const error = await promptCloudModel(settings, PROMPT, fetchFn).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(Error);
    expect(everythingIn(error)).not.toContain('sk-');
    expect(everythingIn(error)).not.toContain(PROMPT);
  });
});
