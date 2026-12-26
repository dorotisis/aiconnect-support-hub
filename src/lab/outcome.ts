import type { ConnectionState, WalletFailureCode } from '@tensorpass/aiconnect';
import { CUT_ANSWER } from './behaviours';
import type { TraceEvent } from './trace';

export interface Outcome {
  connection: ConnectionState['status'];
  answer: 'none' | 'partial' | 'complete';
  answerText: string;
  errorText: string | null;
  code: WalletFailureCode | null;
  stuck: boolean;
  trace: TraceEvent[];
}

export const answerKind = (text: string): Outcome['answer'] =>
  !text.trim() ? 'none' : text.trim() === CUT_ANSWER.trim() ? 'partial' : 'complete';

/** What the person reported, in terms a test can check. A field left out means the report does not say. */
export interface Symptoms {
  answer?: Outcome['answer'];
  error?: boolean;
  errorIncludes?: string;
  /** How to name the reported error in a few words. */
  errorLabel?: string;
  stuck?: boolean;
}

/** One sign from the report next to what a test showed, in the words the page uses. */
export interface Sign { reported: string; observed: string; same: boolean }

const ANSWERS = { none: 'No answer', partial: 'Answer cut off', complete: 'Full answer' };
const NO_ERROR = 'No error message';

export function compare(symptoms: Symptoms, outcome: Outcome): Sign[] {
  const signs: Sign[] = [];
  if (symptoms.stuck !== undefined) {
    const connected = outcome.connection === 'connected' ? 'Connected' : 'Stopped connecting';
    signs.push({ reported: 'Keeps connecting', observed: outcome.stuck ? 'Keeps connecting' : connected, same: outcome.stuck === symptoms.stuck });
  }
  if (symptoms.answer) {
    signs.push({ reported: ANSWERS[symptoms.answer], observed: ANSWERS[outcome.answer], same: outcome.answer === symptoms.answer });
  }
  if (symptoms.error !== undefined) {
    const shown = outcome.errorText !== null;
    const label = symptoms.errorLabel ?? 'Error message';
    const same = shown === symptoms.error && (!symptoms.errorIncludes || outcome.errorText!.includes(symptoms.errorIncludes));
    const observed = !shown ? NO_ERROR : same ? label : symptoms.error ? 'Different error message' : 'Error message';
    signs.push({ reported: symptoms.error ? label : NO_ERROR, observed, same });
  }
  return signs;
}

/** Where a test differs from the report. An empty list means that the test shows the same problem. */
export const differences = (symptoms: Symptoms, outcome: Outcome): Sign[] => compare(symptoms, outcome).filter((sign) => !sign.same);

/** The signs of the report on their own, before any test. */
export function reportedSigns({ stuck, answer, error, errorLabel }: Symptoms): string[] {
  return [
    ...(stuck ? ['Keeps connecting'] : []),
    ...(answer ? [ANSWERS[answer]] : []),
    ...(error === undefined ? [] : [error ? errorLabel ?? 'Error message' : NO_ERROR]),
  ];
}

export type LinkState = 'ok' | 'broken' | 'skipped';
export interface ChainLink { name: string; state: LinkState; note: string }

const WALLET_CODES = ['wallet_locked', 'wallet_not_set_up', 'wallet_stopped', 'wallet_updated', 'wallet_error'];

/** The path of a question, link by link, with the first link that broke. */
export function chainOf(outcome: Outcome): ChainLink[] {
  const { code, answer, connection, stuck } = outcome;
  const connected = connection === 'connected';
  const listed = outcome.trace.some((event) => event.text.startsWith('tool list loaded'));
  let broken = -1;
  let note = '';
  if (stuck) {
    [broken, note] = [1, 'No reply from wallet'];
  } else if (!connected && code && WALLET_CODES.includes(code)) {
    [broken, note] = [0, code];
  } else if (!connected) {
    [broken, note] = [1, code ?? connection];
  } else if (code === 'site_tools_failed') {
    [broken, note] = [2, code];
  } else if (code && answer === 'none') {
    [broken, note] = [3, code];
  } else if (answer === 'partial') {
    [broken, note] = [4, code ?? 'Cut, no error'];
  }
  const reached = connected ? (listed || code === 'site_tools_failed' ? 4 : 1) : 1;
  return ['AI Wallet', 'Site connection', 'Site tools', 'Account in the wallet', 'Full answer'].map((name, index) => {
    if (index === broken) {
      return { name, state: 'broken', note };
    }
    const skipped = broken >= 0 ? index > broken : index > reached;
    return { name, state: skipped ? 'skipped' : 'ok', note: skipped ? 'Not reached' : 'Works' };
  });
}
