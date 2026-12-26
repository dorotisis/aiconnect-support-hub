import { useMemo, useRef, useState } from 'react';
import { AiConnect } from '@tensorpass/aiconnect';
import { AiChatInline, AiConnectProvider } from '@tensorpass/aiconnect-react';
import '@tensorpass/aiconnect-react/styles.css';
import type { SupportCase } from '../cases/cases';
import type { TestRun } from '../cases/evidence';
import { REVIEW_SYSTEM, reviewTools } from './reviewTools';

const GUARDS = { scope: 'Reviewing the open support case in the CloudPulse Repro Desk' };
const LABELS = { get_case: 'Reading the case', get_test_runs: 'Reading the test runs', check_evidence: 'Checking the evidence', get_draft: 'Reading the draft' };

/** A second reader on the specialist's own AI account, through AI Connect. This part uses no scripted wallet. */
export function Reviewer({ support, runs }: { support: SupportCase; runs: TestRun[] }) {
  const [client] = useState(() => new AiConnect({ siteKey: import.meta.env.VITE_TENSORPASS_SITE_KEY }));
  const latest = useRef({ support, runs });
  latest.current = { support, runs };
  const tools = useMemo(() => reviewTools(() => latest.current), []);
  return (
    <AiConnectProvider client={client} locale="en">
      <AiChatInline
        system={REVIEW_SYSTEM} tools={tools} guards={GUARDS} toolLabels={LABELS} title="Second reader"
        intro="Ask before you send the report"
        suggestions={['What is still not proven?', 'Which test should I run next?', 'Is the reply to the user clear?']}
      />
    </AiConnectProvider>
  );
}
