import path from 'node:path';
import { parseArgs } from 'node:util';
import {
  cloudProviders,
  createAi,
  createDecide,
  listLocalModels,
  parseDecisionSettings,
  parseServerAddress,
} from '@tab-organiser/ai';
import type { Ai, CloudProvider, Decide, ModelSettings } from '@tab-organiser/ai';
import { withModel } from './chrome-prompt';

const REPO_DIR = path.resolve(import.meta.dir, '../../..');
const EXTENSION_DIR = path.join(REPO_DIR, 'apps/extension/.output/chrome-mv3');
const OLLAMA_ADDRESS = 'http://localhost:11434/v1';

/** The only place an eval takes a cloud key from. These are the names the providers use. */
const KEY_VARIABLES: Record<CloudProvider, string> = {
  openai: 'OPENAI_API_KEY',
  anthropic: 'ANTHROPIC_API_KEY',
};

/** Reads the provider and model from the command line. Gemini Nano if nothing is given. */
export async function chooseModel(args: string[]): Promise<ModelSettings> {
  const values = readOptions(args);
  switch (values.provider) {
    case 'chrome-nano':
      if (values.model || values.url) {
        throw new Error(
          'Gemini Nano takes no --model or --url. Add --provider to use another model.',
        );
      }
      return { provider: 'chrome-nano' };
    case 'local-server':
      return chooseLocalModel(values.url ?? OLLAMA_ADDRESS, values.model);
    case 'openai':
    case 'anthropic':
      if (values.url) throw new Error('--url only works with --provider local-server.');
      return chooseCloudModel(values.provider, values.model);
    default:
      throw new Error('Unknown provider. Use chrome-nano, local-server, openai or anthropic.');
  }
}

/** The decision model to sort with as well, such as clef-flash, and how sure it must be. */
export type DecideChoice = { model: string; cutOff?: number };

/** Reads `--decide <model>` and `--cut-off <0 to 1>`. Undefined without `--decide`. */
export async function chooseDecide(args: string[]): Promise<DecideChoice | undefined> {
  const values = readOptions(args);
  if (values['cut-off'] !== undefined && !values.decide) {
    throw new Error('--cut-off only works with --decide.');
  }
  if (!values.decide) return undefined;
  const cutOff = values['cut-off'] === undefined ? undefined : Number(values['cut-off']);
  if (cutOff !== undefined && !(cutOff >= 0 && cutOff <= 1)) {
    throw new Error('--cut-off takes a number from 0 to 1.');
  }
  const found = await listLocalModels(OLLAMA_ADDRESS, 'this script');
  if ('problem' in found) throw new Error(found.problem.message);
  const names = found.models.map((name) => name.replace(/:latest$/, ''));
  if (!names.includes(values.decide.replace(/:latest$/, ''))) {
    throw new Error(`Ollama doesn't have "${values.decide}". Run: ollama pull ${values.decide}`);
  }
  // The same check as the app's, so a cloud model can't take the made-up tabs off this computer.
  if (!parseDecisionSettings({ baseUrl: OLLAMA_ADDRESS, model: values.decide })) {
    throw new Error(`"${values.decide}" runs off this computer. Choose a model on this computer.`);
  }
  return { model: values.decide, ...(cutOff !== undefined && { cutOff }) };
}

/**
 * The decision model in Ollama. With a cut-off, answers below it are made fully unsure and the
 * rest fully sure, so any cut-off can be tried without changing the app's own.
 */
export function connectDecide(
  { model, cutOff }: DecideChoice,
  onAnswer: (line: string) => void,
): Decide {
  const decide = createDecide({ baseUrl: OLLAMA_ADDRESS, model }, 'this script');
  return async (state, questions) => {
    const answers = await decide(state, questions);
    for (const answer of Object.values(answers)) {
      if (answer.type !== 'choice') continue;
      onAnswer(`${answer.confidence.toFixed(2)} ${answer.choice}  ${state}`);
      if (cutOff !== undefined) answer.confidence = answer.confidence >= cutOff ? 1 : 0;
    }
    return answers;
  };
}

/**
 * Which cases to run. Everything if nothing is given. `tasks` runs only the cases that sort tabs
 * into tasks with a model, which is all a decision model changes. `first-pile` compares two ways to
 * start with one.
 */
export type CaseChoice = 'all' | 'tasks' | 'scenarios' | 'first-pile';

/** Reads which cases to run from the command line. */
export function chooseCases(args: string[]): CaseChoice {
  const { cases, decide } = readOptions(args);
  if (cases !== 'all' && cases !== 'tasks' && cases !== 'scenarios' && cases !== 'first-pile') {
    throw new Error('Unknown cases. Use --cases all, tasks, scenarios or first-pile.');
  }
  if (cases === 'first-pile' && !decide) {
    throw new Error('--cases first-pile only works with --decide.');
  }
  return cases;
}

/** How many tab orders to run each case in. One if nothing is given. */
export function chooseOrders(args: string[]): number {
  const orders = Number(readOptions(args).orders);
  if (!Number.isInteger(orders) || orders < 1 || orders > 10) {
    throw new Error('--orders takes a whole number from 1 to 10.');
  }
  return orders;
}

/** Whether the decision model reads full task cards, or only the names of open tasks. */
export function chooseCards(args: string[]): boolean {
  const { cards, decide } = readOptions(args);
  if (cards !== 'names' && cards !== 'full') {
    throw new Error('Unknown cards. Use --cards names or --cards full.');
  }
  if (cards === 'full' && !decide) throw new Error('--cards full only works with --decide.');
  return cards === 'full';
}

/** The model's name for the results. */
export function modelName(settings: ModelSettings): string {
  return settings.provider === 'chrome-nano' ? 'Gemini Nano' : settings.model;
}

/** What to tell the user before a cloud run. Nothing for models on their own server or computer. */
export function cloudNotice(settings: ModelSettings, caseCount: number): string | undefined {
  if (settings.provider === 'chrome-nano' || settings.provider === 'local-server') return undefined;
  const { name } = cloudProviders[settings.provider];
  return `Sending ${caseCount} made-up tab lists to ${name}, model ${settings.model}. This uses credit on your ${name} account.`;
}

/** Connects to the model, then runs `run` with it. Only Gemini Nano needs Chrome. */
export async function withChosenModel(
  settings: ModelSettings,
  run: (ai: Ai) => Promise<void>,
): Promise<void> {
  if (settings.provider !== 'chrome-nano') return run(createAi(settings));
  await buildExtension();
  await withModel(EXTENSION_DIR, run);
}

// Node's own errors quote what was typed, which could be a key, so they are replaced.
function readOptions(args: string[]) {
  try {
    return parseArgs({
      args,
      options: {
        provider: { type: 'string', default: 'chrome-nano' },
        model: { type: 'string' },
        url: { type: 'string' },
        cases: { type: 'string', default: 'all' },
        decide: { type: 'string' },
        'cut-off': { type: 'string' },
        cards: { type: 'string', default: 'names' },
        orders: { type: 'string', default: '1' },
      },
    }).values;
  } catch {
    throw new Error(
      'Only --provider, --model, --url, --cases, --decide, --cut-off, --cards and --orders work here, each with a value. API keys go in environment variables.',
    );
  }
}

// Only takes models the app offers, so a typing mistake can't pick an expensive one. What was typed
// isn't repeated, in case it's a key.
function chooseCloudModel(provider: CloudProvider, model: string | undefined): ModelSettings {
  const { name, models } = cloudProviders[provider];
  const ids = models.map(({ id }) => id);
  if (!model || !ids.includes(model)) {
    const problem = model ? `The app doesn't offer that ${name} model.` : 'Add --model <name>.';
    throw new Error(`${problem} Choose from: ${ids.join(', ')}.`);
  }
  const variable = KEY_VARIABLES[provider];
  const apiKey = process.env[variable]?.trim();
  if (!apiKey) {
    throw new Error(`Set the environment variable ${variable} to your ${name} API key first.`);
  }
  return { provider, apiKey, model };
}

// LM Studio answers with another model if it doesn't have the one asked for, so check the list.
async function chooseLocalModel(
  address: string,
  model: string | undefined,
): Promise<ModelSettings> {
  const baseUrl = parseServerAddress(address);
  if (!baseUrl) throw new Error(`"${address}" isn't a server address.`);
  // The second argument is only for messages about blocked extensions, which can't happen here.
  const found = await listLocalModels(baseUrl, 'this script');
  if ('problem' in found) throw new Error(found.problem.message);
  if (!model || !found.models.includes(model)) {
    const problem = model ? `${baseUrl} doesn't have "${model}".` : 'Add --model <name>.';
    throw new Error(`${problem} It offers: ${found.models.join(', ') || 'no models'}.`);
  }
  return { provider: 'local-server', baseUrl, model };
}

async function buildExtension(): Promise<void> {
  console.log('Building the extension...');
  const build = Bun.spawn(['bun', 'run', 'build'], {
    cwd: REPO_DIR,
    stdout: 'ignore',
    stderr: 'inherit',
  });
  if ((await build.exited) !== 0) throw new Error('The extension build failed.');
}
