import type { Ai, Decide } from '@tab-organiser/ai';
import { cases, firstPileCases, scenarioCases, waitingCases } from '../cases';
import {
  chooseCards,
  chooseCases,
  chooseDecide,
  chooseModel,
  chooseOrders,
  cloudNotice,
  connectDecide,
  modelName,
  withChosenModel,
  type CaseChoice,
} from './connect-model';
import { runCase, type CaseResult, type EvalCase } from './eval-case';
import { checkWaitingCase } from './scenario-case';
import { inOrders } from './tab-orders';

/** A finished case. One the model gave no usable answer to scores 0. */
type Outcome = {
  kind: EvalCase['kind'];
  name: string;
  score: number;
  seconds: number;
  failed: boolean;
};

const { settings, choice, decideChoice, withCards, orders } = await readCommand().catch(
  (error: unknown) => {
    console.error(errorMessage(error));
    process.exit(1);
  },
);
const TASK_KINDS = new Set<EvalCase['kind']>([
  'tasks',
  'tasks, one tab at a time',
  'new tabs, tier 2 and AI',
]);
const otherCases = inOrders(casesFor(choice), orders);
const chosenScenarios = choice === 'first-pile' ? [] : inOrders(scenarioCases, orders);
const decideLabel = decideChoice
  ? ` + ${decideChoice.model}${withCards ? ' with cards' : ''}${decideChoice.cutOff === undefined ? '' : ` at ${decideChoice.cutOff}`}`
  : '';
const label = `${settings.provider} / ${modelName(settings)}${decideLabel}`;
/** What the decision model answered in the case being run. */
let decisions: string[] = [];
const decide: Decide | undefined =
  decideChoice && connectDecide(decideChoice, (line) => decisions.push(line));

const notice = cloudNotice(settings, otherCases.length + chosenScenarios.length);
if (notice) console.log(notice);

const outcomes: Outcome[] = [];
const scenarios: Outcome[] = [];
await withChosenModel(settings, async (ai) => {
  for (const evalCase of otherCases) outcomes.push(await scoreCase(evalCase, ai));
  for (const evalCase of chosenScenarios) scenarios.push(await scoreCase(evalCase, ai));
});
// Each kind asks for something else, so one average over all of them would mean little.
for (const kind of new Set(otherCases.map((each) => each.kind))) {
  printTotal(
    kind,
    outcomes.filter((outcome) => outcome.kind === kind),
  );
}

// Apart from the rest, so adding a scenario doesn't move the averages used until now.
for (const kind of new Set(chosenScenarios.map((each) => each.kind))) {
  printTotal(
    `scenarios: ${kind}`,
    scenarios.filter((outcome) => outcome.kind === kind),
  );
}
console.log('\n# Waiting for a feature, so not scored');
for (const { kind, name, waitingFor } of waitingCases) {
  console.log(`      #${waitingFor}  ${kind}: ${name}`);
}

// Misses are the result we came for. Only a case that couldn't be scored fails the run.
if ([...outcomes, ...scenarios].some(({ failed }) => failed)) process.exitCode = 1;

function casesFor(chosen: CaseChoice): EvalCase[] {
  switch (chosen) {
    case 'all':
      return cases;
    case 'tasks':
      return cases.filter(({ kind }) => TASK_KINDS.has(kind));
    case 'first-pile':
      return firstPileCases;
    case 'scenarios':
      return [];
  }
}

async function readCommand() {
  const args = Bun.argv.slice(2);
  for (const waiting of waitingCases) checkWaitingCase(waiting);
  return {
    choice: chooseCases(args),
    settings: await chooseModel(args),
    decideChoice: await chooseDecide(args),
    withCards: chooseCards(args),
    orders: chooseOrders(args),
  };
}

async function scoreCase(evalCase: EvalCase, ai: Ai): Promise<Outcome> {
  const { name, tabs } = evalCase;
  console.log(`\n# ${name} (${tabs.length} tabs)`);
  const replies: string[] = [];
  decisions = [];
  const start = performance.now();
  let result: CaseResult | undefined;
  let problem = '';
  try {
    result = await runCase(
      evalCase,
      async (prompt, options) => {
        const reply = await ai(prompt, options);
        replies.push(reply);
        return reply;
      },
      decide,
      withCards,
    );
  } catch (error: unknown) {
    problem = errorMessage(error);
  }
  const seconds = (performance.now() - start) / 1000;
  const score = result?.score ?? 0;

  console.log(`${label} | ${percent(score)} | ${seconds.toFixed(1)}s`);
  // More than one can also mean that a reply couldn't be read and was asked for again.
  if (replies.length > 1) console.log(`Requests: ${replies.length}`);
  for (const line of decisions) console.log(`  DECIDED ${line}`);
  if (result) {
    console.log(`Checks passed: ${result.checks}`);
    for (const line of result.suggested) console.log(`  ${line}`);
    for (const line of result.misses) console.log(`  MISS ${line}`);
  } else {
    console.log(`  FAILED ${problem}`);
    const lastReply = replies.at(-1);
    if (lastReply !== undefined) console.log(`  Last reply: ${lastReply.slice(0, 500)}`);
  }
  return { kind: evalCase.kind, name, score, seconds, failed: !result };
}

function printTotal(kind: string, done: Outcome[]): void {
  const average = done.reduce((sum, { score }) => sum + score, 0) / done.length;
  const seconds = done.reduce((sum, outcome) => sum + outcome.seconds, 0);
  console.log(`\n# Total for ${kind}: ${label}`);
  for (const outcome of done) {
    const time = `${outcome.seconds.toFixed(1)}s`;
    const note = outcome.failed ? '  no usable answer' : '';
    console.log(
      `${percent(outcome.score).padStart(4)}  ${time.padStart(7)}  ${outcome.name}${note}`,
    );
  }
  console.log(
    `${percent(average).padStart(4)}  ${`${seconds.toFixed(1)}s`.padStart(7)}  Average score, total time`,
  );
}

function percent(share: number): string {
  return `${Math.round(share * 100)}%`;
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
