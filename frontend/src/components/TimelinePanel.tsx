import type { JSX } from 'react';
import type {
  ActionStreamEvent,
  CompleteStreamEvent,
  EvidenceStreamEvent,
  ProgressStreamEvent,
  ScenarioStreamEvent,
  ThoughtStreamEvent
} from '../types/unified-contract';

interface TimelinePanelProps {
  events: ScenarioStreamEvent[];
  maxItems: number;
  compactMode: boolean;
}

function getMessage(event: ScenarioStreamEvent): string {
  if (event.type === 'thought') {
    const typedEvent: ThoughtStreamEvent = event;
    return typedEvent.data.message;
  }

  if (event.type === 'action') {
    const typedEvent: ActionStreamEvent = event;
    return typedEvent.data.message;
  }

  if (event.type === 'progress') {
    const typedEvent: ProgressStreamEvent = event;
    return typedEvent.data.message ?? `Progress ${typedEvent.data.value}%`;
  }

  if (event.type === 'evidence') {
    const typedEvent: EvidenceStreamEvent = event;
    const source = typedEvent.data.source ?? 'UNKNOWN';
    const state = typedEvent.data.state ?? 'N/A';
    return `${source} evidence updated (${state})`;
  }

  const typedEvent: CompleteStreamEvent = event;
  return typedEvent.data.summary;
}

export function TimelinePanel({ events, maxItems, compactMode }: TimelinePanelProps): JSX.Element {
  if (events.length === 0) {
    return <section className="panel empty-state">Timeline is empty.</section>;
  }

  const limitedEvents = events.slice(-maxItems);

  return (
    <section className={`panel timeline-panel${compactMode ? ' compact-mode' : ''}`}>
      <h2 className="panel-title">Enterprise Realtime Timeline</h2>
      <div className="timeline-list">
        {limitedEvents.map((event) => (
          <article key={event.id} className={`timeline-item type-${event.type}`}>
            <span className="time">{new Date(event.timestamp).toLocaleTimeString()}</span>
            <div className="content">
              <span className="phase">{event.type.toUpperCase()}</span>
              <p className="message">{getMessage(event)}</p>
            </div>
          </article>
        ))}
      </div>
      {events.length > limitedEvents.length && (
        <p className="truncation-note">
          Showing latest {limitedEvents.length} of {events.length} events (cognitive load guardrail).
        </p>
      )}
    </section>
  );
}
