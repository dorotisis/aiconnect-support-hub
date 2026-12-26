import type { Behaviour } from '../lab/behaviours';
import type { Symptoms } from '../lab/outcome';

export interface Check { id: string; title: string; why: string; behaviour: Behaviour; control?: boolean }

export interface SupportCase {
  id: string;
  title: string;
  from: string;
  words: string;
  reportedSymptoms: string[];
  symptoms: Symptoms;
  checks: Check[];
  expected: string;
  /** Text used once exactly one cause fits. */
  finding: string;
  part: string;
  reply: string;
  article: { title: string; change: string };
}

const HEALTHY: Check = { id: 'healthy', title: 'Nothing is broken', why: 'Control: the same question on a working setup', behaviour: { kind: 'healthy' }, control: true };
const CONNECT_OK: Check = { id: 'healthy', title: 'Nothing is broken', why: 'Control: the visitor approves the site', behaviour: { kind: 'connectOk' }, control: true };

export const CASES: SupportCase[] = [
  {
    id: 'cut-answer',
    title: 'The answer stops in the middle',
    from: 'Visitor, Chrome on Windows',
    words: 'I asked how to add a monitor. The answer just stops in the middle of a sentence. There is no error. I thought that was the whole answer, so I got stuck in the form.',
    reportedSymptoms: ['The answer is partial', 'No error is shown'],
    symptoms: { answer: 'partial', error: false },
    checks: [
      HEALTHY,
      { id: 'provider-drops', title: 'The AI provider drops the answer', why: 'The connection breaks after a few words', behaviour: { kind: 'failMidAnswer', code: 'answer_interrupted', status: 502 } },
      { id: 'stopped-in-wallet', title: 'The visitor stops it in AI Wallet', why: 'Stop was pressed in the wallet, not on the site', behaviour: { kind: 'failMidAnswer', code: 'answer_stopped', status: 499 } },
      { id: 'token-limit', title: 'The answer reaches the token limit', why: 'The model ends early with finishReason "length"', behaviour: { kind: 'cutAnswer', finishReason: 'length' } },
    ],
    expected: 'The chat says that the answer stopped before the end, as it does when the provider drops the answer.',
    finding: 'An answer cut by the token limit is shown as a finished answer. The SDK receives finishReason "length" but shows no error, so the visitor cannot tell that text is missing.',
    part: '@tensorpass/aiconnect',
    reply: 'Hi,\n\nThank you for the clear description. You did nothing wrong. What you describe matches an answer that reached its length limit. The chat should have told you that it was not complete, and it did not.\n\nWhat you can do now: write "Continue from where you stopped" in the same chat. The full steps are also in the article "Add a website monitor".\n\nI have written this up for our engineers with the steps to reproduce it.\n\nBest regards,\nCloudPulse Support',
    article: { title: 'AI chat connection troubleshooting', change: 'Add a section "The answer looks unfinished": ask the assistant to continue, or open the article it used. Say that the chat may not show an error in this case.' },
  },
  {
    id: 'tools-down',
    title: 'The assistant answers nothing, but the site works',
    from: 'Site owner, Edge on Windows',
    words: 'Since this morning the assistant on our help page gives a message that the site\'s tools are not responding. The site itself is fine. Is your AI down?',
    reportedSymptoms: ['No answer', 'The error mentions the site\'s tools'],
    symptoms: { answer: 'none', error: true, errorIncludes: 'tools are not responding' },
    checks: [
      HEALTHY,
      { id: 'provider-down', title: 'The AI provider is down', why: 'What the site owner suspects', behaviour: { kind: 'refuseChat', code: 'provider_down', status: 503 } },
      { id: 'one-tool-fails', title: 'One tool returns an error', why: 'The tools load, but the search itself fails', behaviour: { kind: 'toolCallFails' } },
      { id: 'tool-list-fails', title: 'The site\'s tools do not load', why: 'The site answers 503 when the chat asks which tools it has', behaviour: { kind: 'toolListFails' } },
    ],
    expected: 'The chat loads the site\'s tools and answers.',
    finding: 'The site\'s own tools do not load, so the SDK stops the question before it reaches the AI account. The AI provider is not the cause.',
    part: 'The site\'s own tool server (not an SDK bug)',
    reply: 'Hi,\n\nThe AI is not down. The chat stops earlier: it cannot load the tools that your own site gives it, so the question never reaches the AI account.\n\nPlease check the server behind your chat tools:\n1. Open its address from outside your network.\n2. Look for 5xx answers in its log since this morning.\n3. Check if anything was deployed or restarted at that time.\n\nIf it answers normally and the message stays, send me the time of one failed question and I will look further.\n\nBest regards,\nCloudPulse Support',
    article: { title: 'AI chat connection troubleshooting', change: 'Add for site owners: "This site\'s tools are not responding" means that your tool server did not answer. It does not mean that the AI provider is down.' },
  },
  {
    id: 'connected-but-fails',
    title: 'It says Connected, but nothing works',
    from: 'Visitor, Chrome on macOS',
    words: 'The chat says Connected but every question gives me red text and no answer. I disconnected and connected again two times. Same thing.',
    reportedSymptoms: ['No answer', 'Some error is shown, text not given'],
    symptoms: { answer: 'none', error: true },
    checks: [
      HEALTHY,
      { id: 'signed-out', title: 'The AI account is signed out', why: 'The site stays connected, the account behind it does not', behaviour: { kind: 'refuseChat', code: 'account_signed_out', status: 401 } },
      { id: 'no-credit', title: 'The AI account has no credit', why: 'The provider refuses every question', behaviour: { kind: 'refuseChat', code: 'account_no_credit', status: 402 } },
      { id: 'locked', title: 'AI Wallet is locked', why: 'The wallet cannot use any account', behaviour: { kind: 'refuseChat', code: 'wallet_locked', status: 403 } },
    ],
    expected: 'The chat answers, or its message tells the visitor what to fix.',
    finding: '',
    part: 'Not known yet',
    reply: 'Hi,\n\n"Connected" means that the site may use your AI. It does not yet mean that your AI account can answer, so connecting again does not help here.\n\nThe red text says which problem it is. Which one do you see?\n1. "signed you out": sign in to your AI account again in AI Wallet.\n2. "has no credit left": add credit, or choose another account in AI Wallet.\n3. "is locked": unlock AI Wallet.\n\nIf it is something else, please copy the text here. Do not send passwords or API keys.\n\nBest regards,\nCloudPulse Support',
    article: { title: 'AI chat connection troubleshooting', change: 'Explain that "Connected" is about the site, not about the AI account, and list the three messages with their fixes.' },
  },
  {
    id: 'connect-hangs',
    title: 'The connect button never finishes',
    from: 'Visitor, Firefox on Linux',
    words: 'I press the connect button and it only says Connecting. I waited for minutes. No message, no window that I can see.',
    reportedSymptoms: ['Stays on Connecting', 'No error is shown'],
    symptoms: { error: false, stuck: true },
    checks: [
      CONNECT_OK,
      { id: 'window-closed', title: 'The visitor closes the wallet window', why: 'The most common reason for a failed connection', behaviour: { kind: 'connectRefused', code: 'wallet_window_closed', status: 403 } },
      { id: 'declined', title: 'The visitor declines the site', why: 'Decline was pressed in the wallet', behaviour: { kind: 'connectRefused', code: 'site_declined', status: 403 } },
      { id: 'no-reply', title: 'The wallet window waits unseen', why: 'The wallet got the request, and nobody answers it', behaviour: { kind: 'connectNeverAnswers' } },
    ],
    expected: 'The visitor finishes in the wallet window, or the page tells them where to look.',
    finding: 'The page waits as long as the wallet does not answer. A wallet window hidden behind the browser gives exactly this picture. Waiting is reasonable, since a person may need time to approve, but the visitor gets no hint.',
    part: 'Visitor setup first (not confirmed as an SDK bug)',
    reply: 'Hi,\n\nThe page is waiting for an answer from AI Wallet. Most likely its window is open behind your browser.\n\nPlease try this:\n1. Minimize the browser and look for a small AI Wallet window.\n2. If you do not see one, select the AI Wallet icon in the Firefox toolbar.\n3. Approve the site there. The page connects on its own.\n\nIf there is no window at all, please send me your Firefox and AI Wallet versions.\n\nBest regards,\nCloudPulse Support',
    article: { title: 'AI chat connection troubleshooting', change: 'Add "It stays on Connecting": look for the AI Wallet window behind the browser, then the toolbar icon.' },
  },
];
