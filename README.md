# CloudPulse Repro Desk

A support desk that reproduces AI Connect failures step by step on the real SDK, before anyone writes a bug report. I built it for my application as Support Specialist at TensorPass. Built with help from Claude Opus 5.6.

**[Open the live demo](https://dorotisis.github.io/aiconnect-support-hub/)**. It needs no account, and one report takes about a minute.

![The start page: what the desk is for, four steps, and the first message from a user](docs/start.png)

CloudPulse is a fictional product. This is a demo built with [TensorPass AI Connect](https://github.com/tensorpass/aiconnect). All reports are samples.

## Why I made it

People write "the chat does not work". Engineers need the exact step where it broke. The work of support is between the two, so this demo shows that part: reproduce first, then report.

## Try it in one minute

1. Open the demo and scroll to the first message.
2. Select **Run tests** in the bar at the bottom. A working setup and three possible causes run one after another, and you see the chat in each. The page follows the running test by itself.
3. Select **Repeat it**, then **Read report**.
4. Select **Next message** and try the third one too. There the right answer is not to escalate yet.

## What it does

1. You open a problem report in the user's own words.
2. You run each possible cause. A test creates a new `AiConnect` client and shows what the visitor would see.
3. Each card shows the signs from the report next to what the test showed: ✓ for the same, ✕ for different. Open a card to see the chat and the step where it broke.
4. A cause counts as confirmed only if it is the only one that fits, it was reproduced twice, and a working setup does not show the problem.
5. You get a report for engineers, a reply to the user and a change for the help article. Nothing is sent.

![A working setup and three causes tested. Only one shows the same signs as the report: the answer reaches the token limit](docs/tests.png)

### The four reports

| Report | Result |
|---|---|
| The answer stops in the middle | The token limit cut it, and the SDK shows no error |
| The assistant answers nothing, but the site works | The site's own tools do not load. The AI is not down |
| It says Connected, but nothing works | Three causes look the same. Ask the user for the exact text |
| The connect button never finishes | The wallet got the request, and nobody answers it |

When several causes look the same, the desk does not pick one. It asks the user a question that tells them apart:

![Three causes fit, so the desk says to ask the user first and shows the reply](docs/ask-the-user.png)

It works on a phone too:

<img src="docs/phone.png" alt="The desk on a phone, with the broken chat and the next step" width="300">

## How it works

```mermaid
flowchart LR
  Desk[Repro Desk] --> Lab[Test in the lab]
  Lab --> SDK[AI Connect SDK, real]
  SDK --> Wallet[Wallet and model, scripted]
  SDK --> Tools[Site tools, scripted]
  Lab --> Result[What the visitor sees, error code, trace]
  Result --> Evidence[Compare with the report]
  Evidence --> Drafts[Report, reply, article]
  Reader[Second reader, AiChatInline] --> Account[Your own AI account]
  Reader --> Evidence
```

AI Connect looks for AI Wallet at `window.aiwallet`. Each test puts a scripted wallet there for a moment, creates an `AiConnect` client, and puts back the wallet that was there before. The SDK then runs as it does on a real site.

### Failures the lab can cause

| What breaks | Code from the SDK | What the visitor sees |
|---|---|---|
| The provider drops the answer | `answer_interrupted` | Partial answer and an error |
| The visitor stops it in the wallet | `answer_stopped` | Partial answer and an error |
| The answer reaches the token limit | none | Partial answer, no error |
| The AI provider is down | `provider_down` | An error |
| The site's tools do not load | `site_tools_failed` | An error |
| One tool returns an error | none | The assistant says that the search is not available |
| The AI account is signed out | `account_signed_out` | An error, while the site stays connected |
| The AI account has no credit | `account_no_credit` | An error, while the site stays connected |
| AI Wallet is locked | `wallet_locked` | An error, while the site stays connected |
| The visitor closes the wallet window | `wallet_window_closed` | An error |
| The visitor declines the site | `site_declined` | An error |
| Nobody answers in the wallet window | none | "Connecting" with no end |

## What is real and what is simulated

| Real | Simulated |
|---|---|
| `@tensorpass/aiconnect` and `@tensorpass/aiconnect-react` 0.1.27 | AI Wallet: a scripted object with the same `WalletProvider` interface |
| Connection states, tool loop, guards, failure codes and texts | The model's words and the reason an answer ends |
| `useAiChat` in the lab, `AiChatInline` for the second reader | The site's tools and the user reports |

The lab shows how the SDK reacts to a failure. It does not prove what happened on a user's computer.

## Second reader

The chat at the end of a case runs on your own AI account through AI Connect. It has four read-only tools:

| Tool | Returns |
|---|---|
| `get_case` | The user's words, their setup and the symptoms |
| `get_test_runs` | Every test that ran, what the visitor saw, and what was not tested |
| `check_evidence` | The checklist and the verdict |
| `get_draft` | The report for engineers or the reply to the user |

The rest of the desk works without it. You need AI Wallet or an OpenRouter sign-in. A site key is optional (`VITE_TENSORPASS_SITE_KEY`).

## Run it

Node.js 22.12 or later.

```bash
npm install
npm run dev
npm test
npm run build
```

`npm test` runs every cause of every report on the real SDK, so a new SDK version that changes a behaviour fails a test.

## Where things are

- `src/lab`: the scripted wallet, the test runner and the outcome
- `src/cases`: the reports, the evidence rules and the drafts
- `src/review`: the second reader and its tools
- `src/ui`: the page
- `tests`: every cause on the real SDK, the evidence rules and the reviewer's tools

## Limits

- The four reports are samples, not real tickets.
- The second reader's tools have automated tests. Its answers depend on the model you connect.
- Tested in Chrome on desktop and at phone width.

## License

Apache-2.0
