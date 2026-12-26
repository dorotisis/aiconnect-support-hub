# CloudPulse Repro Desk

A support desk that reproduces AI Connect failures step by step on the real SDK, before anyone writes a bug report. I built it for my application as Support Specialist at TensorPass.

CloudPulse is a fictional product. This is a demo built with [TensorPass AI Connect](https://github.com/tensorpass/aiconnect). All reports are samples.

Live demo: https://dorotisis.github.io/aiconnect-support-hub/

## What it does

The page guides you through four steps: read, test, check, write. The bar at the bottom always says what to do next.

1. You open a problem report in the user's own words.
2. You run each possible cause. A test creates a new `AiConnect` client and shows what the visitor would see.
3. The desk compares each result with the report and marks what fits and what does not.
4. A cause counts as confirmed only if it is the only one that fits, it was reproduced twice, and a working setup does not show the problem.
5. You get a report for engineers, a reply to the user and a change for the help article. Nothing is sent.

| Report | Result |
|---|---|
| The answer stops in the middle | The token limit cut it, and the SDK shows no error |
| The assistant answers nothing, but the site works | The site's own tools do not load. The AI is not down |
| It says Connected, but nothing works | Three causes look the same. Ask the user for the exact text |
| The connect button never finishes | The wallet got the request, and nobody answers it |

## What is real and what is simulated

| Real | Simulated |
|---|---|
| `@tensorpass/aiconnect` and `@tensorpass/aiconnect-react` 0.1.27 | AI Wallet: a scripted object with the same `WalletProvider` interface |
| Connection states, tool loop, guards, failure codes and texts | The model's words and the reason an answer ends |
| `useAiChat` in the tests, `AiChatInline` for the second reader | The site's tools and the user reports |

The lab shows how the SDK reacts to a failure. It does not prove what happened on a user's computer.

## Second reader

The chat at the end of a case runs on your own AI account through AI Connect. It reads the case, the test runs and the drafts with four read-only tools: `get_case`, `get_test_runs`, `check_evidence` and `get_draft`. The rest of the desk works without it. You need AI Wallet or an OpenRouter sign-in. A site key is optional (`VITE_TENSORPASS_SITE_KEY`).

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
