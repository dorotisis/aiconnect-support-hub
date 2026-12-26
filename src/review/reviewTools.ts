import { toolError } from '@tensorpass/aiconnect';
import type { ToolDefinition, ToolSource } from '@tensorpass/aiconnect';
import type { SupportCase } from '../cases/cases';
import { weigh } from '../cases/evidence';
import type { TestRun } from '../cases/evidence';
import { describe, engineerReport } from '../cases/report';
import { differences, reportedSigns } from '../lab/outcome';

const none = { type: 'object', properties: {} };
const TOOLS: ToolDefinition[] = [
  { name: 'get_case', description: 'The open support case: the user\'s own words, their setup and the symptoms.', annotations: { readOnlyHint: true }, inputSchema: none },
  { name: 'get_test_runs', description: 'Every test the specialist ran on this case, what the visitor saw, and how it differs from the report. Also lists tests that were not run.', annotations: { readOnlyHint: true }, inputSchema: none },
  { name: 'check_evidence', description: 'The evidence checklist and the verdict: open, confirmed or ask-user.', annotations: { readOnlyHint: true }, inputSchema: none },
  {
    name: 'get_draft', description: 'The current draft for engineers, or the reply to the user.', annotations: { readOnlyHint: true },
    inputSchema: { type: 'object', properties: { kind: { type: 'string', enum: ['engineer_report', 'user_reply'] } }, required: ['kind'] },
  },
];

export const REVIEW_SYSTEM = `You review the work of a support specialist before a problem report goes to engineers.
Call get_case, get_test_runs and check_evidence before you answer. Use only what they return.
Say what is proven, what is only assumed, and which single test or question to the user comes next.
Never call a problem confirmed if the verdict is not "confirmed". The lab scripts the wallet and the AI account, so it does not prove what happened on the user's computer.
If asked about a draft, call get_draft and point to exact sentences. Nothing you write is sent to anyone.
Do not ask for passwords or API keys. Answer in short, plain sentences.`;

export function reviewTools(current: () => { support: SupportCase; runs: TestRun[] }): ToolSource {
  return {
    listTools: async () => TOOLS,
    async callTool(name, args) {
      const { support, runs } = current();
      switch (name) {
        case 'get_case':
          return JSON.stringify({ title: support.title, from: support.from, words: support.words, symptoms: reportedSigns(support.symptoms) });
        case 'get_test_runs':
          return JSON.stringify({
            runs: runs.map((run) => ({ test: run.checkId, saw: describe(run.outcome), differs_from_report: differences(support.symptoms, run.outcome) })),
            not_run: weigh(support, runs).untested,
          });
        case 'check_evidence': {
          const { items, verdict, matching, ruledOut } = weigh(support, runs);
          return JSON.stringify({ verdict, checklist: items, fits: matching, ruled_out: ruledOut });
        }
        case 'get_draft':
          if (args.kind === 'engineer_report') {
            return engineerReport(support, runs, navigator.userAgent);
          }
          return args.kind === 'user_reply' ? support.reply : toolError('kind must be "engineer_report" or "user_reply".');
        default:
          return toolError(`There is no tool named ${name}.`);
      }
    },
  };
}
