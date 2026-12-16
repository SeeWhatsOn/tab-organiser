import { cloudProviders } from './cloud-providers';
import type { CloudSettings } from './model-settings';
import type { ModelProblem } from './model-status';

// Every message here is our own wording. Provider replies and browser errors can quote part of the
// key, so they are only compared with known values and never passed on.

/** The codes OpenAI and Anthropic use when money, not speed, is the limit. */
const SPENDING_CODES = new Set<unknown>([
  'insufficient_quota',
  'credit_balance_exhausted',
  'organization_spend_limit_exceeded',
  'project_spend_limit_exceeded',
  'api_key_spend_limit_exceeded',
  'organization_usage_limit_exceeded',
  'enforced_spend_limit_reached',
]);

const BROWSER_BLOCKED = 'CORS requests are not allowed for this Organization';

/** Spots a missing or mistyped key before anything is sent. */
export function keyProblem({ provider, apiKey }: CloudSettings): ModelProblem | undefined {
  const { name, keysUrl } = cloudProviders[provider];
  if (!apiKey) {
    return {
      message: `${name} needs your API key. Add one in AI settings.`,
      help: { label: `Create an ${name} key`, url: keysUrl },
    };
  }
  // Keys are plain letters and symbols. A browser refuses to send others, and may quote the key.
  return /^[\x21-\x7e]+$/.test(apiKey) ? undefined : rejectedKey(name, keysUrl);
}

/** Explains a failed reply. `body` is the reply as text, which is read but never repeated. */
export function replyProblem(
  { provider, model }: CloudSettings,
  status: number,
  body: string,
): ModelProblem {
  const { name, keysUrl, billingUrl } = cloudProviders[provider];
  const error = readError(body);
  if (status === 402 || (status === 429 && error.codes.some((code) => SPENDING_CODES.has(code)))) {
    return {
      message: `Your ${name} account has no credit left or has reached its spending limit.`,
      help: { label: `Open ${name} billing`, url: billingUrl },
    };
  }
  switch (status) {
    case 401:
      return error.message.startsWith(BROWSER_BLOCKED)
        ? {
            message: `Your ${name} organisation doesn't allow requests from a browser. Use a key from another organisation.`,
          }
        : rejectedKey(name, keysUrl);
    case 403:
      return {
        message: `Your ${name} key isn't allowed to do this. Check that the key can list models and use "${model}", and that ${name} works in your country.`,
        help: { label: `Check your ${name} keys`, url: keysUrl },
      };
    case 404:
      return {
        message: `${name} doesn't offer the model "${model}" to your account. Choose another in AI settings.`,
      };
    case 429:
      return {
        message: `${name} has had too many requests from you. Wait a minute and try again.`,
      };
    default:
      return status >= 500
        ? { message: `${name} has a problem (error ${status}). Try again later.` }
        : { message: `${name} couldn't accept the request (error ${status}).` };
  }
}

/** For when no reply arrived. */
export function unreachable({ provider }: CloudSettings): ModelProblem {
  return {
    message: `Can't reach ${cloudProviders[provider].name}. Check your internet connection.`,
  };
}

function rejectedKey(name: string, keysUrl: string): ModelProblem {
  return {
    message: `${name} rejected your API key. Check it, or add a new one in AI settings.`,
    help: { label: `Check your ${name} keys`, url: keysUrl },
  };
}

/** Pulls out the parts of an error reply that we compare with known values. */
function readError(body: string): { message: string; codes: unknown[] } {
  const error = property(parseJson(body), 'error');
  const message = property(error, 'message');
  return {
    message: typeof message === 'string' ? message : '',
    codes: [
      property(error, 'code'),
      property(error, 'type'),
      property(property(error, 'details'), 'error_code'),
    ],
  };
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

function property(value: unknown, key: string): unknown {
  return typeof value === 'object' && value !== null
    ? (value as Record<string, unknown>)[key]
    : undefined;
}
