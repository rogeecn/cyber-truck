import type { JSX } from 'react';
import type { ApprovalGate } from '../types/unified-contract';

interface StatusPanelProps {
  summary: string;
  analysisText: string;
  latestThought: string;
  latestAction: string;
  progress: number;
  approvalGate: ApprovalGate | null;
  interactionsCount: number;
  streamState: 'idle' | 'connecting' | 'active';
}

export function StatusPanel({
  summary,
  analysisText,
  latestThought,
  latestAction,
  progress,
  approvalGate,
  interactionsCount,
  streamState
}: StatusPanelProps): JSX.Element {
  const statusTone = approvalGate?.status === 'APPROVED'
    ? 'approved'
    : approvalGate?.status === 'REJECTED'
      ? 'rejected'
      : approvalGate?.status === 'PENDING'
        ? 'pending'
        : 'neutral';

  const progressTone = progress >= 100 ? 'complete' : progress >= 66 ? 'advanced' : progress > 0 ? 'active' : 'idle';

  return (
    <section className={`panel status-panel status-tone-${statusTone} progress-tone-${progressTone} stream-tone-${streamState}`}>
      <h2 className="panel-title">Enterprise Execution Status</h2>

      <div className="status-grid">
        <div className="status-item status-metric progress-metric">
          <span className="label">Progress</span>
          <span className="value">{progress}%</span>
          <div className="progress-bar" aria-hidden="true">
            <span style={{ width: `${Math.max(0, Math.min(100, progress))}%` }} />
          </div>
        </div>

        <div className="status-item status-metric">
          <span className="label">Signals</span>
          <span className="value">{interactionsCount}</span>
        </div>

        <div className="status-item status-metric">
          <span className="label">Approval</span>
          <span className="value">{approvalGate?.status ?? 'PENDING_INPUT'}</span>
        </div>

        <div className="status-item status-metric">
          <span className="label">Action</span>
          <span className="value">{approvalGate?.action ?? 'NONE'}</span>
        </div>
      </div>

      <div className="message-box highlight-box" aria-live="polite">
        <span className="label">Enterprise Assessment</span>
        <p>{analysisText}</p>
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
