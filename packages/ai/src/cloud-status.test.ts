import { describe, expect, it } from 'vitest';
import { cloudStatus } from './cloud-status';
import type { CloudProvider, CloudSettings } from './model-settings';

const KEY = 'sk-made-up-0123456789abcdef';

const gpt: CloudSettings = { provider: 'openai', apiKey: KEY, model: 'gpt-6-luna' };
const claude: CloudSettings = { provider: 'anthropic', apiKey: KEY, model: 'claude-haiku-5-5' };

/** A provider that gives one answer to everything, and records what it was sent. */
function fakeProvider(status: number, body: unknown = {}) {
  const requests: Request[] = [];
  async function fetchFn(url: RequestInfo | URL, init?: RequestInit): Promise<Response> {
    requests.push(new Request(url, init));
    return new Response(JSON.stringify(body), { status });
  }
  return { fetchFn, requests };
}

async function offline(): Promise<Response> {
  throw new TypeError(`Failed to fetch with ${KEY}`);
}

describe('cloudStatus', () => {
  it('checks the OpenAI key and model without sending a prompt', async () => {
    const { fetchFn, requests } = fakeProvider(200, { id: gpt.model });
    expect(await cloudStatus(gpt, fetchFn)).toEqual({ state: 'ready' });
    expect(requests.map(({ method, url }) => `${method} ${url}`)).toEqual([
      'GET https://api.openai.com/v1/models/gpt-6-luna',
    ]);
    expect(requests[0]?.headers.get('authorization')).toBe(`Bearer ${KEY}`);
  });

  it('checks the Anthropic key and model, with the header its docs ask browsers for', async () => {
    const { fetchFn, requests } = fakeProvider(200, { id: claude.model });
    expect(await cloudStatus(claude, fetchFn)).toEqual({ state: 'ready' });
    expect(requests.map(({ method, url }) => `${method} ${url}`)).toEqual([
      'GET https://api.anthropic.com/v1/models/claude-haiku-5-5',
    ]);
    const headers = requests[0]?.headers;
    expect(headers?.get('x-api-key')).toBe(KEY);
    expect(headers?.get('anthropic-version')).toBeTruthy();
    expect(headers?.get('anthropic-dangerous-direct-browser-access')).toBe('true');
  });

  it('asks for a key when there is none, and sends nothing', async () => {
    const { fetchFn, requests } = fakeProvider(200);
    expect(await cloudStatus({ ...gpt, apiKey: '' }, fetchFn)).toMatchObject({
      state: 'unavailable',
      message: expect.stringMatching(/OpenAI.*needs.*key/),
    });
    expect(requests).toEqual([]);
  });

  // A browser refuses to send such a key, and its error can quote it.
  it.each(['sk-made up', 'sk-“quoted”', 'sk-made\nup'])(
    'rejects the mistyped key %j, and sends nothing',
    async (apiKey) => {
      const { fetchFn, requests } = fakeProvider(200);
      expect(await cloudStatus({ ...gpt, apiKey }, fetchFn)).toMatchObject({
        state: 'unavailable',
        message: expect.stringContaining('rejected'),
      });
      expect(requests).toEqual([]);
    },
  );

  it.each<[string, CloudSettings, number, unknown, RegExp]>([
    ['a rejected key', gpt, 401, {}, /OpenAI rejected your API key/],
    ['a rejected key', claude, 401, {}, /Anthropic rejected your API key/],
    ['a key without permission', gpt, 403, {}, /isn't allowed/],
    ['a model it lacks', claude, 404, {}, /claude-haiku-5-5/],
    ['a rate limit', gpt, 429, {}, /too many requests.*wait/i],
    ['a rate limit', claude, 429, {}, /too many requests.*wait/i],
    ['no credit', gpt, 429, { error: { code: 'credit_balance_exhausted' } }, /credit|spending/],
    ['no credit', gpt, 429, { error: { type: 'insufficient_quota' } }, /credit|spending/],
    ['no credit', claude, 402, {}, /credit|spending/],
    [
      'a spending limit',
      claude,
      429,
      { error: { details: { error_code: 'enforced_spend_limit_reached' } } },
      /credit|spending/,
    ],
    [
      'an organisation that blocks browsers',
      claude,
      401,
      { error: { message: 'CORS requests are not allowed for this Organization because of x' } },
      /organisation.*browser/,
    ],
    ['an outage', claude, 529, {}, /problem.*529/],
  ])('explains %s from %j (%i)', async (_name, settings, status, body, expected) => {
    expect(await cloudStatus(settings, fakeProvider(status, body).fetchFn)).toMatchObject({
      state: 'unavailable',
      message: expect.stringMatching(expected),
    });
  });

  it('says it could not connect when nothing answers', async () => {
    const status = await cloudStatus(gpt, offline);
    expect(status).toMatchObject({ message: expect.stringMatching(/Can't reach OpenAI/) });
    expect(JSON.stringify(status)).not.toContain('sk-');
  });

  it.each(
    (['openai', 'anthropic'] satisfies CloudProvider[]).flatMap((provider) =>
      [400, 401, 402, 403, 404, 429, 500].map((status) => [provider, status] as const),
    ),
  )('never repeats a key that %s echoes in error %i', async (provider, status) => {
    const echo = { error: { message: `Incorrect API key provided: ${KEY}`, code: KEY, type: KEY } };
    const result = await cloudStatus(
      { provider, apiKey: KEY, model: 'any' },
      fakeProvider(status, echo).fetchFn,
    );
    expect(result.state).toBe('unavailable');
    expect(JSON.stringify(result)).not.toContain('sk-');
  });
});
