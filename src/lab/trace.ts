export interface TraceEvent { ms: number; source: 'page' | 'wallet' | 'sdk' | 'tools'; text: string }

export class Trace {
  readonly events: TraceEvent[] = [];
  private readonly start = performance.now();

  add(source: TraceEvent['source'], text: string): void {
    this.events.push({ ms: Math.round(performance.now() - this.start), source, text });
  }
}
