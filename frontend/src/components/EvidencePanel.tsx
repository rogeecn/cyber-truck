import type { JSX } from 'react';
import type { UnifiedInteractionResponse } from '../types/unified-contract';

interface EvidencePanelProps {
  interactions: UnifiedInteractionResponse[];
  maxCards: number;
  compactMode: boolean;
}

export function EvidencePanel({ interactions, maxCards, compactMode }: EvidencePanelProps): JSX.Element {
  if (interactions.length === 0) {
    return <section className="panel empty-state">No evidence captured yet.</section>;
  }

  const limited = interactions.slice(0, maxCards);

  return (
    <section className={`panel evidence-panel${compactMode ? ' compact-mode' : ''}`}>
      <h2 className="panel-title">Enterprise Evidence Feed</h2>
      <div className="evidence-list">
        {limited.map((interaction) => (
          <article
            className="evidence-card"
            key={`${interaction.trace.traceId}:${interaction.metadata.source}`}
          >
            <div className="detail-row">
              <span className="label">Source</span>
              <span className="value">{interaction.metadata.source}</span>
            </div>

            <div className="detail-row">
              <span className="label">Type</span>
              <span className="value">{interaction.evidence.type}</span>
            </div>

            <div className="detail-row">
              <span className="label">State</span>
              <span className="value">{interaction.status.state}</span>
            </div>

            <div className="detail-row">
              <span className="label">Risk</span>
              <span className="value">{interaction.risk.level} / {interaction.risk.score}</span>
            </div>

            {!compactMode && (
              <pre className="code-block">
                {JSON.stringify(interaction.evidence.content.normalizedData, null, 2)}
              </pre>
            )}
          </article>
        ))}
      </div>
      {interactions.length > limited.length && (
        <p className="truncation-note">
          Showing {limited.length} of {interactions.length} interactions (cognitive load guardrail).
        </p>
      )}
    </section>
  );
}
