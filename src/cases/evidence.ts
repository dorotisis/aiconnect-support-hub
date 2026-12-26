import type { SupportCase } from './cases';
import { differences } from '../lab/outcome';
import type { Outcome } from '../lab/outcome';

export interface TestRun { checkId: string; outcome: Outcome; at: string }

export interface Evidence {
  /** Checks that showed the reported problem, in the order of the case. */
  matching: string[];
  ruledOut: string[];
  untested: string[];
  items: { text: string; done: boolean }[];
  verdict: 'open' | 'confirmed' | 'ask-user';
}

/** What the runs prove so far. A cause is confirmed only if it fits alone, twice, and the control run is clean. */
export function weigh(support: SupportCase, runs: TestRun[]): Evidence {
  const checkById = (id: string) => support.checks.find((check) => check.id === id)!;
  const tested = new Set(runs.map((run) => run.checkId));
  const fits = (id: string) => runs.filter((run) => run.checkId === id)
    .every((run) => differences(support.symptoms, run.outcome).length === 0);
  const causes = support.checks.filter((check) => !check.control);
  const matching = causes.filter((check) => tested.has(check.id) && fits(check.id)).map((check) => check.id);
  const ruledOut = causes.filter((check) => tested.has(check.id) && !fits(check.id)).map((check) => check.id);
  const untested = support.checks.filter((check) => !tested.has(check.id)).map((check) => check.id);
  const controlRuns = runs.filter((run) => checkById(run.checkId).control);
  const controlClean = controlRuns.length > 0
    && controlRuns.every((run) => differences(support.symptoms, run.outcome).length > 0 && run.outcome.errorText === null);
  const twice = matching.length > 0 && matching.every((id) => runs.filter((run) => run.checkId === id).length >= 2);
  const allTested = untested.length === 0;
  const items = [
    { text: 'A working setup does not show the problem', done: controlClean },
    { text: 'The problem was reproduced', done: matching.length > 0 },
    { text: 'It was reproduced twice', done: twice },
    { text: 'Every other cause was tested', done: allTested },
    { text: 'Only one cause fits the report', done: allTested && matching.length === 1 },
  ];
  const verdict = allTested && controlClean && matching.length > 1 ? 'ask-user'
    : items.every((item) => item.done) ? 'confirmed' : 'open';
  return { matching, ruledOut, untested, items, verdict };
}
