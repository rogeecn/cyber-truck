import type { JSX } from 'react';
import type { ApprovalGate } from '../types/unified-contract';

interface StatusPanelProps {
  summary: string;
  progress: number;
  approvalGate: ApprovalGate | null;
  interactionsCount: number;
  streamState: 'idle' | 'connecting' | 'active';
}

export function StatusPanel({
  summary,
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
      <h2 className="panel-title">ENTERPRISE EXECUTION STATUS</h2>

      <div className="status-grid-mini compact-status-grid">
        <div className="status-mini-item">
          <span className="label">进度</span>
          <span className="value">{progress}%</span>
          <div className="progress-bar" aria-hidden="true">
            <span style={{ width: `${Math.max(0, Math.min(100, progress))}%` }} />
          </div>
        </div>

        <div className="status-mini-item">
          <span className="label">信号</span>
          <span className="value">{interactionsCount}</span>
        </div>

        <div className="status-mini-item">
          <span className="label">审批</span>
          <span className="value">{approvalGate?.status ?? 'PENDING_INPUT'}</span>
        </div>

        <div className="status-mini-item">
          <span className="label">动作</span>
          <span className="value">{approvalGate?.action ?? 'NONE'}</span>
        </div>
      </div>

      <div className="message-box compact-summary-box" aria-live="polite">
        <span className="label">摘要</span>
        <p>{summary}</p>
      </div>
    </section>
  );
}
