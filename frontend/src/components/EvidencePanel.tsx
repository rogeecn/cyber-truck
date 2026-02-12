import { useEffect, useMemo, useState, type JSX } from 'react';
import type {
  ActionStreamEvent,
  ApprovalGate,
  CompleteStreamEvent,
  EvidenceStreamEvent,
  ProgressStreamEvent,
  ScenarioStreamEvent,
  ThoughtStreamEvent,
  UnifiedInteractionResponse
} from '../types/unified-contract';

interface EvidencePanelProps {
  summary: string;
  analysisText: string;
  latestThought: string;
  latestAction: string;
  progress: number;
  approvalGate: ApprovalGate | null;
  streamState: 'idle' | 'connecting' | 'active';
  timelineEvents: ScenarioStreamEvent[];
  interactions: UnifiedInteractionResponse[];
  investigationInteraction: UnifiedInteractionResponse | null;
  targetAsset: string;
  compactMode: boolean;
  analysisCompletedTick: number;
}

type ModuleId = 'status' | 'timeline' | 'evidence' | 'drilldown';

const moduleOrder: ModuleId[] = ['status', 'timeline', 'evidence', 'drilldown'];

const moduleTitleMap: Record<ModuleId, string> = {
  status: 'ENTERPRISE EXECUTION STATUS',
  timeline: 'ENTERPRISE REALTIME TIMELINE',
  evidence: 'ENTERPRISE EVIDENCE FEED',
  drilldown: 'ENTERPRISE INVESTIGATION DRILLDOWN'
};

const moduleIconMap: Record<ModuleId, string> = {
  status: '🧠',
  timeline: '⏱',
  evidence: '🔍',
  drilldown: '🛰'
};

function getStreamEventMessage(event: ScenarioStreamEvent): string {
  if (event.type === 'thought') {
    return (event as ThoughtStreamEvent).data.message;
  }

  if (event.type === 'action') {
    return (event as ActionStreamEvent).data.message;
  }

  if (event.type === 'progress') {
    const data = (event as ProgressStreamEvent).data;
    return data.message ?? `进度更新：${data.value}%`;
  }

  if (event.type === 'evidence') {
    const data = (event as EvidenceStreamEvent).data;
    return `${data.source ?? 'UNKNOWN'} 证据已更新`;
  }

  return (event as CompleteStreamEvent).data.summary;
}

function getApprovalStatusLabel(approvalGate: ApprovalGate | null): string {
  if (approvalGate?.status === 'APPROVED') {
    return '已批准';
  }

  if (approvalGate?.status === 'REJECTED') {
    return '已驳回';
  }

  if (approvalGate?.status === 'PENDING') {
    return '待审批';
  }

  if (approvalGate?.status === 'NOT_REQUIRED') {
    return '无需审批';
  }

  return '等待中';
}

function getActionLabel(approvalGate: ApprovalGate | null): string {
  if (approvalGate?.action === 'BLOCK') {
    return '阻断';
  }

  if (approvalGate?.action === 'OBSERVE') {
    return '观察';
  }

  return '无动作';
}

function getAgentIcon(interaction: UnifiedInteractionResponse | null, fallback: string): string {
  if (interaction?.visual_hint.icon && interaction.visual_hint.icon.trim().length > 0) {
    return interaction.visual_hint.icon;
  }

  return fallback;
}

export function EvidencePanel({
  summary,
  analysisText,
  latestThought,
  latestAction,
  progress,
  approvalGate,
  streamState,
  timelineEvents,
  interactions,
  investigationInteraction,
  targetAsset,
  compactMode,
  analysisCompletedTick
}: EvidencePanelProps): JSX.Element {
  const [collapsedModules, setCollapsedModules] = useState<Record<ModuleId, boolean>>({
    status: false,
    timeline: false,
    evidence: false,
    drilldown: false
  });

  useEffect(() => {
    if (streamState === 'connecting') {
      setCollapsedModules({
        status: false,
        timeline: false,
        evidence: false,
        drilldown: false
      });
    }
  }, [streamState]);

  useEffect(() => {
    if (analysisCompletedTick <= 0) {
      return;
    }

    setCollapsedModules({
      status: true,
      timeline: true,
      evidence: true,
      drilldown: true
    });
  }, [analysisCompletedTick]);

  const recentTimeline = useMemo(() => {
    return timelineEvents.slice(-12).reverse();
  }, [timelineEvents]);

  const limitedInteractions = useMemo(() => {
    return interactions.slice(0, 6);
  }, [interactions]);

  const evidenceAgentIcon = useMemo(() => {
    return getAgentIcon(interactions[0] ?? null, moduleIconMap.evidence);
  }, [interactions]);

  const drilldownAgentIcon = useMemo(() => {
    return getAgentIcon(investigationInteraction, moduleIconMap.drilldown);
  }, [investigationInteraction]);

  const toggleModule = (moduleId: ModuleId): void => {
    setCollapsedModules((previous) => ({
      ...previous,
      [moduleId]: !previous[moduleId]
    }));
  };

  return (
    <section className={`panel evidence-panel unified-feed-panel${compactMode ? ' compact-mode' : ''}`}>
      <h2 className="panel-title">Evidence Feed</h2>

      <div className="feed-stream-shell">
        {moduleOrder.map((moduleId) => {
          const isCollapsed = collapsedModules[moduleId];
          const moduleTitle = moduleTitleMap[moduleId];

          let agentIcon = moduleIconMap[moduleId];
          if (moduleId === 'evidence') {
            agentIcon = evidenceAgentIcon;
          }

          if (moduleId === 'drilldown') {
            agentIcon = drilldownAgentIcon;
          }

          return (
            <article key={moduleId} className={`feed-module-card${isCollapsed ? ' collapsed' : ''}`}>
              <button type="button" className="feed-module-header" onClick={() => toggleModule(moduleId)}>
                <span className="feed-module-agent">{agentIcon}</span>
                <span className="feed-module-title">{moduleTitle}</span>
                <span className="feed-module-toggle">{isCollapsed ? '展开' : '收起'}</span>
              </button>

              {!isCollapsed && (
                <div className="feed-module-content">
                  {moduleId === 'status' && (
                    <div className="status-stream-content">
                      <div className="status-grid-mini">
                        <div className="status-mini-item">
                          <span className="label">进度</span>
                          <span className="value">{progress}%</span>
                        </div>
                        <div className="status-mini-item">
                          <span className="label">审批</span>
                          <span className="value">{getApprovalStatusLabel(approvalGate)}</span>
                        </div>
                        <div className="status-mini-item">
                          <span className="label">动作</span>
                          <span className="value">{getActionLabel(approvalGate)}</span>
                        </div>
                        <div className="status-mini-item">
                          <span className="label">流状态</span>
                          <span className="value">{streamState}</span>
                        </div>
                      </div>

                      <div className="message-box highlight-box">
                        <span className="label">分析结论</span>
                        <p>{analysisText}</p>
                      </div>

                      <div className="message-box">
                        <span className="label">执行摘要</span>
                        <p>{summary}</p>
                      </div>

                      <div className="message-box">
                        <span className="label">最新思考</span>
                        <p>{latestThought}</p>
                      </div>

                      <div className="message-box">
                        <span className="label">最新动作</span>
                        <p>{latestAction}</p>
                      </div>
                    </div>
                  )}

                  {moduleId === 'timeline' && (
                    <div className="timeline-stream-list">
                      {recentTimeline.length === 0 ? (
                        <p className="empty-state">等待实时时间线事件...</p>
                      ) : (
                        recentTimeline.map((event) => (
                          <article key={event.id} className={`timeline-item type-${event.type}`}>
                            <span className="time">{new Date(event.timestamp).toLocaleTimeString([], { hour12: false })}</span>
                            <div className="content">
                              <span className="phase">{event.type.toUpperCase()}</span>
                              <p className="message">{getStreamEventMessage(event)}</p>
                            </div>
                          </article>
                        ))
                      )}
                    </div>
                  )}

                  {moduleId === 'evidence' && (
                    <div className="evidence-stream-list">
                      {limitedInteractions.length === 0 ? (
                        <p className="empty-state">等待证据流数据...</p>
                      ) : (
                        limitedInteractions.map((interaction) => (
                          <article
                            className="evidence-card"
                            key={`${interaction.trace.traceId}:${interaction.metadata.source}`}
                          >
                            <div className="detail-row">
                              <span className="label">来源</span>
                              <span className="value">{interaction.metadata.source}</span>
                            </div>

                            <div className="detail-row">
                              <span className="label">类型</span>
                              <span className="value">{interaction.evidence.type}</span>
                            </div>

                            <div className="detail-row">
                              <span className="label">状态</span>
                              <span className="value">{interaction.status.state}</span>
                            </div>

                            <div className="detail-row">
                              <span className="label">风险</span>
                              <span className="value">{interaction.risk.level} / {interaction.risk.score}</span>
                            </div>

                            {!compactMode && (
                              <pre className="code-block">
                                {JSON.stringify(interaction.evidence.content.normalizedData, null, 2)}
                              </pre>
                            )}
                          </article>
                        ))
                      )}
                    </div>
                  )}

                  {moduleId === 'drilldown' && (
                    <div className="drilldown-stream-content">
                      {investigationInteraction ? (
                        <>
                          <p>
                            当前资产 <strong>{targetAsset}</strong> 已锁定数据源 <strong>{investigationInteraction.metadata.source}</strong>
                          </p>
                          <p>{investigationInteraction.status.message}</p>
                          <div className="drilldown-grid">
                            <span>风险</span>
                            <strong>
                              {investigationInteraction.risk.level} / {investigationInteraction.risk.score}
                            </strong>
                            <span>阶段</span>
                            <strong>{investigationInteraction.status.phase}</strong>
                            <span>Trace</span>
                            <strong>{investigationInteraction.trace.traceId}</strong>
                          </div>
                        </>
                      ) : (
                        <p className="empty-state">请先在 TOPOLOGY 区域选择节点触发钻取信息。</p>
                      )}
                    </div>
                  )}
                </div>
              )}
            </article>
          );
        })}
      </div>
    </section>
  );
}
