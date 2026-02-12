import { useEffect, useMemo, useState, type JSX } from 'react';
import type {
  ActionStreamEvent,
  CompleteStreamEvent,
  EvidenceStreamEvent,
  ProgressStreamEvent,
  ScenarioStreamEvent,
  ThoughtStreamEvent,
  UnifiedInteractionResponse
} from '../types/unified-contract';

interface EvidencePanelProps {
  streamState: 'idle' | 'connecting' | 'active';
  timelineEvents: ScenarioStreamEvent[];
  interactions: UnifiedInteractionResponse[];
  compactMode: boolean;
  analysisCompletedTick: number;
}

type ModuleId = 'timeline' | 'evidence';

const moduleOrder: ModuleId[] = ['timeline', 'evidence'];

const moduleTitleMap: Record<ModuleId, string> = {
  timeline: 'ENTERPRISE REALTIME TIMELINE',
  evidence: 'ENTERPRISE EVIDENCE FEED'
};

const moduleIconMap: Record<ModuleId, string> = {
  timeline: '⏱',
  evidence: '🔍'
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

function getAgentIcon(interaction: UnifiedInteractionResponse | null, fallback: string): string {
  if (interaction?.visual_hint.icon && interaction.visual_hint.icon.trim().length > 0) {
    return interaction.visual_hint.icon;
  }

  return fallback;
}

function getStreamStateLabel(streamState: 'idle' | 'connecting' | 'active'): string {
  if (streamState === 'active') {
    return '运行中';
  }

  if (streamState === 'connecting') {
    return '连接中';
  }

  return '待机';
}

export function EvidencePanel({
  streamState,
  timelineEvents,
  interactions,
  compactMode,
  analysisCompletedTick
}: EvidencePanelProps): JSX.Element {
  const [collapsedModules, setCollapsedModules] = useState<Record<ModuleId, boolean>>({
    timeline: false,
    evidence: false
  });

  useEffect(() => {
    if (streamState === 'connecting') {
      setCollapsedModules({
        timeline: false,
        evidence: false
      });
    }
  }, [streamState]);

  useEffect(() => {
    if (analysisCompletedTick <= 0) {
      return;
    }

    setCollapsedModules({
      timeline: true,
      evidence: true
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

  const toggleModule = (moduleId: ModuleId): void => {
    setCollapsedModules((previous) => ({
      ...previous,
      [moduleId]: !previous[moduleId]
    }));
  };

  return (
    <section className={`panel evidence-panel unified-feed-panel stream-${streamState}${compactMode ? ' compact-mode' : ''}`}>
      <h2 className="panel-title feed-title">
        <span>Evidence Feed</span>
        <span className={`feed-stream-badge state-${streamState}`}>
          <span className="feed-stream-dot" aria-hidden="true" />
          {getStreamStateLabel(streamState)}
        </span>
      </h2>

      <div className="feed-stream-shell">
        {moduleOrder.map((moduleId) => {
          const isCollapsed = collapsedModules[moduleId];
          const moduleTitle = moduleTitleMap[moduleId];
          const moduleAgentIcon = moduleId === 'evidence' ? evidenceAgentIcon : moduleIconMap[moduleId];

          return (
            <article key={moduleId} className={`feed-module-card${isCollapsed ? ' collapsed' : ''}`}>
              <button type="button" className="feed-module-header" onClick={() => toggleModule(moduleId)}>
                <span className="feed-module-agent">{moduleAgentIcon}</span>
                <span className="feed-module-title">{moduleTitle}</span>
                <span className="feed-module-toggle">{isCollapsed ? '展开' : '收起'}</span>
              </button>

              {!isCollapsed && (
                <div className="feed-module-content">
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
                </div>
              )}
            </article>
          );
        })}
      </div>
    </section>
  );
}
