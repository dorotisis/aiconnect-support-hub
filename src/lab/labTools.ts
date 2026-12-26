import { toolError } from '@tensorpass/aiconnect';
import type { ToolSource } from '@tensorpass/aiconnect';
import type { Behaviour } from './behaviours';
import type { Trace } from './trace';

/** The site's tools in a test: one search, which can fail when it is listed or when it is called. */
export function labTools(behaviour: Behaviour, trace: Trace): ToolSource {
  return {
    async listTools() {
      if (behaviour.kind === 'toolListFails') {
        trace.add('tools', 'tool list failed: 503 from the site');
        throw new Error('503 Service Unavailable');
      }
      trace.add('tools', 'tool list loaded: 1 tool');
      return [{
        name: 'search_articles',
        description: 'Search the CloudPulse help articles.',
        annotations: { readOnlyHint: true },
        inputSchema: { type: 'object', properties: { query: { type: 'string' } }, required: ['query'] },
      }];
    },
    async callTool(name) {
      if (behaviour.kind === 'toolCallFails') {
        trace.add('tools', `${name} returned an error`);
        return toolError('The article index is unavailable.');
      }
      trace.add('tools', `${name} returned 1 article`);
      return JSON.stringify({ results: [{ slug: 'add-a-website-monitor', title: 'Add a website monitor' }] });
    },
  };
}
