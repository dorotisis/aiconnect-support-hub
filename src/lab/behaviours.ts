import type { WalletFailureCode } from '@tensorpass/aiconnect';

export const QUESTION = 'How do I add a website monitor?';

export const FULL_ANSWER =
  'To add a monitor, open Monitors and select New monitor. Enter the address of your site, choose how often to check it, '
  + 'and set the status code you expect. Then select Save. The first check runs within one minute.';

export const CUT_ANSWER = FULL_ANSWER.slice(0, FULL_ANSWER.indexOf('choose how') + 9);

/** What the scripted wallet, its model or the site's tools do in one test. */
export type Behaviour =
  | { kind: 'healthy' }
  | { kind: 'cutAnswer'; finishReason: 'length' | 'contentFilter' }
  | { kind: 'failMidAnswer'; code: WalletFailureCode; status: number }
  | { kind: 'refuseChat'; code: WalletFailureCode; status: number }
  | { kind: 'toolListFails' }
  | { kind: 'toolCallFails' }
  | { kind: 'connectOk' }
  | { kind: 'connectRefused'; code: WalletFailureCode; status: number }
  | { kind: 'connectNeverAnswers' };

export const isConnectTest = (behaviour: Behaviour) => behaviour.kind.startsWith('connect');
