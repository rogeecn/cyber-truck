import type { JSX } from 'react';
import type { ApprovalGate } from '../types/unified-contract';

interface StatusPanelProps {
  summary: string;
  latestThought: string;
  latestAction: string;
  progress: number;
  approvalGate: ApprovalGate | null;
  interactionsCount: number;
}

export function StatusPanel({
  summary,
  latestThought,
  latestAction,
  progress,
  approvalGate,
  interactionsCount
}: StatusPanelProps): JSX.Element {
  return (
    <section className="panel status-panel">
      <h2 className="panel-title">Execution Status</h2>

      <div className="status-grid">
        <div className="status-item">
          <span className="label">Progress</span>
          <span className="value">{progress}%</span>
        </div>

        <div className="status-item">
          <span className="label">Interactions</span>
          <span className="value">{interactionsCount}</span>
        </div>

        <div className="status-item">
          <span className="label">Approval</span>
          <span className="value">{approvalGate?.status ?? 'PENDING_INPUT'}</span>
        </div>

        <div className="status-item">
          <span className="label">Action</span>
          <span className="value">{approvalGate?.action ?? 'NONE'}</span>
        </div>
      </div>

      <div className="message-box">
        <span className="label">Summary</span>
        <p>{summary}</p>
      </div>

      <div className="message-box">
        <span className="label">Thought</span>
        <p>{latestThought}</p>
      </div>

      <div className="message-box">
        <span className="label">Action</span>
        <p>{latestAction}</p>
      </div>
    </section>
  );
}
