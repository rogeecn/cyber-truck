import { useEffect, useMemo, useRef, type CSSProperties, type JSX, type WheelEvent } from 'react';
import type {
  ActionStreamEvent,
  CompleteData,
  CompleteStreamEvent,
  ConclusionRecommendedAction,
  EvidenceStreamEvent,
  ProgressStreamEvent,
  ScenarioStreamEvent,
  ThoughtStreamEvent,
  UnifiedInteractionResponse
} from '../types/unified-contract';

interface EvidencePanelProps {
  streamState: 'idle' | 'connecting' | 'active';
  timelineEvents: ScenarioStreamEvent[];
  compactMode: boolean;
  analysisCompletedTick: number;
}

interface EventVisualMeta {
  icon: string;
  title: string;
  agent: string;
  lane: string;
}

type FlowStateKind = 'inflight' | 'contested' | 'resolved';

interface FlowState {
  kind: FlowStateKind;
  label: string;
}

interface FeedEventViewModel {
  event: ScenarioStreamEvent;
  visualMeta: EventVisualMeta;
  flowState: FlowState;
  timeLabel: string;
  message: string;
  progressValue: number | null;
  evidenceInteraction: UnifiedInteractionResponse | null;
  completeData: CompleteData | null;
}

interface LaneGroup {
  id: string;
  lane: string;
  agent: string;
  laneColor: string;
  events: FeedEventViewModel[];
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

function normalizeLane(raw: string): string {
  return raw.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'default';
}

function getLaneColor(lane: string): string {
  let hash = 0;
  for (let index = 0; index < lane.length; index += 1) {
    hash = (hash << 5) - hash + lane.charCodeAt(index);
    hash |= 0;
  }

  const hue = Math.abs(hash) % 360;
  return `hsl(${hue} 88% 68%)`;
}

function getEventVisualMeta(event: ScenarioStreamEvent): EventVisualMeta {
  if (event.type === 'thought') {
    const data = (event as ThoughtStreamEvent).data;
    const agent = data.agent ?? 'flow-coordinator';
    return {
      icon: '🧠',
      title: 'Agent 思考',
      agent,
      lane: normalizeLane(agent)
    };
  }

  if (event.type === 'action') {
    const data = (event as ActionStreamEvent).data;
    const source = data.source ?? 'flow-coordinator';
    return {
      icon: '⚙️',
      title: 'Agent 执行',
      agent: source,
      lane: normalizeLane(source)
    };
  }

  if (event.type === 'progress') {
    const data = (event as ProgressStreamEvent).data;
    const phase = data.phase ?? 'COLLECT';
    return {
      icon: '📶',
      title: `阶段进度 · ${phase}`,
      agent: 'flow-coordinator',
      lane: normalizeLane(phase)
    };
  }

  if (event.type === 'evidence') {
    const data = (event as EvidenceStreamEvent).data;
    const source = data.source ?? data.interaction?.metadata.source ?? 'unknown-source';
    return {
      icon: '🔎',
      title: '证据写入',
      agent: source,
      lane: normalizeLane(source)
    };
  }

  return {
    icon: '✅',
    title: '研判结论',
    agent: 'flow-coordinator',
    lane: 'decision'
  };
}

function getEventMessage(event: ScenarioStreamEvent): string {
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
    return `${data.source ?? 'UNKNOWN'} 已提交证据并完成关联分析`;
  }

  const completeData = (event as CompleteStreamEvent).data;
  return completeData.final_conclusion?.summary ?? completeData.summary;
}

function getProgressValue(event: ScenarioStreamEvent): number | null {
  if (event.type !== 'progress') {
    return null;
  }

  const value = Number((event as ProgressStreamEvent).data.value);
  if (!Number.isFinite(value)) {
    return null;
  }

  return Math.max(0, Math.min(100, value));
}

function getEvidenceInteraction(event: ScenarioStreamEvent): UnifiedInteractionResponse | null {
  if (event.type !== 'evidence') {
    return null;
  }

  return (event as EvidenceStreamEvent).data.interaction ?? null;
}

function getCompleteData(event: ScenarioStreamEvent): CompleteData | null {
  if (event.type !== 'complete') {
    return null;
  }

  return (event as CompleteStreamEvent).data;
}

function formatActionPriority(priority: ConclusionRecommendedAction['priority']): string {
  if (priority === 'P0') {
    return 'P0 · 立即执行';
  }

  if (priority === 'P1') {
    return 'P1 · 优先跟进';
  }

  return 'P2 · 常规跟进';
}

function joinEvidenceRefs(completeData: CompleteData): string {
  if (!completeData.final_conclusion?.key_findings) {
    return '无';
  }

  const refs = completeData.final_conclusion.key_findings
    .flatMap((item) => item.evidence_refs)
    .map((item) => `${item.source}/${item.taskId ?? 'task-unknown'}`);

  if (refs.length === 0) {
    return '无';
  }

  return refs.slice(0, 4).join(' · ');
}

function getFlowState(event: ScenarioStreamEvent): FlowState {
  if (event.type === 'complete') {
    return {
      kind: 'resolved',
      label: '收敛完成'
    };
  }

  if (event.type === 'progress') {
    const progress = getProgressValue(event);
    if (progress !== null && progress >= 100) {
      return {
        kind: 'resolved',
        label: '阶段完成'
      };
    }

    return {
      kind: 'inflight',
      label: '处理中'
    };
  }

  if (event.type === 'evidence') {
    const data = (event as EvidenceStreamEvent).data;
    const state = data.state ?? data.interaction?.status.state;

    if (state === 'PENDING_APPROVAL' || state === 'FOUND') {
      return {
        kind: 'contested',
        label: '待决策'
      };
    }

    if (state === 'REJECTED') {
      return {
        kind: 'contested',
        label: '有分歧'
      };
    }

    if (state === 'MITIGATED' || state === 'BENIGN') {
      return {
        kind: 'resolved',
        label: '已收敛'
      };
    }
  }

  return {
    kind: 'inflight',
    label: '处理中'
  };
}

function formatEventTime(timestamp: string): string {
  return new Date(timestamp).toLocaleTimeString([], { hour12: false });
}

function bubbleWheelToFeedContainer<T extends HTMLElement>(
  event: WheelEvent<T>,
  feedContainer: HTMLDivElement | null
): void {
  if (feedContainer === null || event.deltaY === 0) {
    return;
  }

  const scroller = event.currentTarget;
  const scrollingDown = event.deltaY > 0;
  const scrollingUp = event.deltaY < 0;
  const reachedTop = scroller.scrollTop <= 0;
  const reachedBottom = scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 1;

  if ((scrollingDown && reachedBottom) || (scrollingUp && reachedTop)) {
    event.preventDefault();
    feedContainer.scrollTop += event.deltaY;
  }
}

function isNearBottom(container: HTMLDivElement, threshold = 24): boolean {
  return container.scrollHeight - container.scrollTop - container.clientHeight <= threshold;
}

function getLatestProgressEvent(events: ScenarioStreamEvent[]): ProgressStreamEvent | null {
  for (let index = events.length - 1; index >= 0; index -= 1) {
    const event = events[index];
    if (event.type === 'progress') {
      return event as ProgressStreamEvent;
    }
  }

  return null;
}

export function EvidencePanel({
  streamState,
  timelineEvents,
  compactMode,
  analysisCompletedTick
}: EvidencePanelProps): JSX.Element {
  const feedStreamRef = useRef<HTMLDivElement | null>(null);
  const shouldAutoFollowRef = useRef<boolean>(true);

  const unifiedEvents = useMemo(() => {
    return timelineEvents.slice(-48);
  }, [timelineEvents]);

  const filteredEvents = useMemo(() => {
    return unifiedEvents.filter((event) => event.type !== 'progress');
  }, [unifiedEvents]);

  const latestProgressEvent = useMemo(() => {
    return getLatestProgressEvent(timelineEvents);
  }, [timelineEvents]);

  const hasCompleteEvent = useMemo(() => {
    return timelineEvents.some((event) => event.type === 'complete');
  }, [timelineEvents]);

  const groupedEvents = useMemo(() => {
    const groups: LaneGroup[] = [];

    filteredEvents.forEach((event, index) => {
      const visualMeta = getEventVisualMeta(event);
      const flowState = getFlowState(event);

      const viewModel: FeedEventViewModel = {
        event,
        visualMeta,
        flowState,
        timeLabel: formatEventTime(event.timestamp),
        message: getEventMessage(event),
        progressValue: getProgressValue(event),
        evidenceInteraction: getEvidenceInteraction(event),
        completeData: getCompleteData(event)
      };

      const latestGroup = groups[groups.length - 1];
      if (latestGroup && latestGroup.lane === visualMeta.lane && latestGroup.agent === visualMeta.agent) {
        latestGroup.events.push(viewModel);
        return;
      }

      groups.push({
        id: `${visualMeta.lane}-${index}`,
        lane: visualMeta.lane,
        agent: visualMeta.agent,
        laneColor: getLaneColor(visualMeta.lane),
        events: [viewModel]
      });
    });

    return groups;
  }, [filteredEvents]);

  const analysisFinished = analysisCompletedTick > 0 && streamState === 'idle';
  const showStageProgressCard = !hasCompleteEvent && (streamState === 'connecting' || streamState === 'active');
  const pinnedProgressValue = latestProgressEvent ? (getProgressValue(latestProgressEvent) ?? 0) : 0;
  const pinnedProgressPhase = latestProgressEvent?.data.phase ?? (streamState === 'connecting' ? 'CONNECT' : 'COLLECT');
  const pinnedProgressMessage = latestProgressEvent
    ? getEventMessage(latestProgressEvent)
    : (streamState === 'connecting'
        ? '正在建立实时流连接，等待首个阶段进度事件...'
        : '正在等待阶段进度更新...');
  const pinnedProgressTimeLabel = latestProgressEvent ? formatEventTime(latestProgressEvent.timestamp) : null;

  const handleFeedScroll = (): void => {
    const container = feedStreamRef.current;
    if (container === null) {
      return;
    }

    shouldAutoFollowRef.current = isNearBottom(container);
  };

  useEffect(() => {
    const container = feedStreamRef.current;
    if (container === null) {
      return;
    }

    if (shouldAutoFollowRef.current || isNearBottom(container)) {
      container.scrollTop = container.scrollHeight;
      shouldAutoFollowRef.current = true;
    }
  }, [filteredEvents, streamState]);

  return (
    <section
      className={`panel evidence-panel unified-feed-panel stream-${streamState}${compactMode ? ' compact-mode' : ''}${analysisFinished ? ' analysis-finished' : ''} density-live`}
    >
      <h2 className="panel-title feed-title">
        <span>Evidence Feed</span>

        <div className="feed-title-controls">
          <span className={`feed-stream-badge state-${streamState}`}>
            <span className="feed-stream-dot" aria-hidden="true" />
            {getStreamStateLabel(streamState)}
          </span>
        </div>
      </h2>

      <div className="feed-stream-shell feed-event-stream" ref={feedStreamRef} onScroll={handleFeedScroll}>
        {showStageProgressCard && (
          <section className="feed-stage-progress-card" aria-live="polite">
            <header className="feed-stage-progress-head">
              <div className="feed-stage-progress-title-wrap">
                <span className="feed-stage-progress-icon" aria-hidden="true">📶</span>
                <div>
                  <p className="feed-stage-progress-title">阶段进度</p>
                  <p className="feed-stage-progress-phase">{pinnedProgressPhase}</p>
                </div>
              </div>

              <span className="feed-stage-progress-percent">{pinnedProgressValue}%</span>
              {pinnedProgressTimeLabel && <span className="feed-stage-progress-time">{pinnedProgressTimeLabel}</span>}
            </header>

            <p className="feed-stage-progress-message">{pinnedProgressMessage}</p>

            <div
              className="feed-stage-progress-bar"
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={pinnedProgressValue}
              aria-label={`阶段进度 ${pinnedProgressValue}%`}
            >
              <span style={{ width: `${pinnedProgressValue}%` }} />
            </div>
          </section>
        )}

        {groupedEvents.length === 0 ? (
          <p className="empty-state">等待 Start Realtime Stream 后展示多 Agent 协作分析流...</p>
        ) : (
          groupedEvents.map((group) => {
            const laneStyle: CSSProperties = {
              '--lane-color': group.laneColor
            } as CSSProperties;

            return (
              <section key={group.id} className={`feed-lane-group lane-${group.lane}`} style={laneStyle}>
                <header className="feed-lane-head">
                  <span className="feed-lane-swatch" aria-hidden="true" />
                  <span className="feed-lane-agent">Agent · {group.agent}</span>
                  <span className="feed-lane-count">{group.events.length} 条事件</span>
                </header>

                <div className="feed-lane-events">
                  {group.events.map((viewModel) => {
                    const {
                      event,
                      visualMeta,
                      flowState,
                      timeLabel,
                      message,
                      progressValue,
                      evidenceInteraction,
                      completeData
                    } = viewModel;

                    return (
                      <article key={event.id} className={`feed-event-item type-${event.type}`}>
                        <header className="feed-event-head">
                          <span className="feed-event-icon" aria-hidden="true">
                            {visualMeta.icon}
                          </span>

                          <div className="feed-event-heading">
                            <p className="feed-event-title">{visualMeta.title}</p>
                            <p className="feed-event-agent">Lane · {visualMeta.lane}</p>
                          </div>

                          <div className="feed-event-meta-right">
                            <span className={`feed-flow-state ${flowState.kind}`}>{flowState.label}</span>
                            <span className="feed-event-time">{timeLabel}</span>
                          </div>
                        </header>

                        <div className="feed-event-body">
                          <p className="feed-event-message">{message}</p>

                          {progressValue !== null && (
                            <div
                              className="feed-event-progress"
                              role="progressbar"
                              aria-valuemin={0}
                              aria-valuemax={100}
                              aria-valuenow={progressValue}
                              aria-label={`当前进度 ${progressValue}%`}
                            >
                              <span style={{ width: `${progressValue}%` }} />
                            </div>
                          )}

                          {evidenceInteraction && (
                            <div className="feed-event-evidence-grid">
                              <div className="detail-row">
                                <span className="label">来源</span>
                                <span className="value">{evidenceInteraction.metadata.source}</span>
                              </div>

                              <div className="detail-row">
                                <span className="label">状态</span>
                                <span className="value">{evidenceInteraction.status.phase} / {evidenceInteraction.status.state}</span>
                              </div>

                              <div className="detail-row">
                                <span className="label">风险</span>
                                <span className="value">{evidenceInteraction.risk.level} / {evidenceInteraction.risk.score}</span>
                              </div>

                              {!compactMode && (
                                <pre
                                  className="feed-event-json"
                                  onWheel={(event) => bubbleWheelToFeedContainer(event, feedStreamRef.current)}
                                >
                                  {JSON.stringify(evidenceInteraction.evidence.content.normalizedData, null, 2)}
                                </pre>
                              )}
                            </div>
                          )}

                          {completeData && (
                            <div className="feed-event-complete">
                              <span className={`complete-badge action-${completeData.approvalGate.action.toLowerCase()}`}>
                                {completeData.approvalGate.status} · {completeData.approvalGate.action}
                              </span>
                              <span className="complete-meta">交互节点 {completeData.interactionsCount}</span>
                              {completeData.final_conclusion && (
                                <>
                                  <span className="complete-meta">结论等级 {completeData.final_conclusion.verdict}</span>
                                  {typeof completeData.final_conclusion.confidence === 'number' && (
                                    <span className="complete-meta">置信度 {Math.round(completeData.final_conclusion.confidence * 100)}%</span>
                                  )}
                                  <p className="feed-event-message">{completeData.final_conclusion.explanation}</p>

                                  {completeData.analysis && (
                                    <div className="feed-conclusion-section">
                                      <p className="feed-conclusion-title">模型分析补充</p>
                                      <p className="feed-event-message">
                                        {completeData.analysis.source} / {completeData.analysis.model}
                                        {completeData.analysis.fallback ? '（fallback）' : ''}
                                      </p>
                                      <p className="feed-event-message">{completeData.analysis.text}</p>
                                    </div>
                                  )}

                                  {completeData.final_conclusion.key_findings && completeData.final_conclusion.key_findings.length > 0 && (
                                    <div className="feed-conclusion-section">
                                      <p className="feed-conclusion-title">关键发现</p>
                                      <ul className="feed-conclusion-list">
                                        {completeData.final_conclusion.key_findings.map((finding, findingIndex) => (
                                          <li key={`${finding.title}-${findingIndex}`}>
                                            <strong>{finding.title}</strong>
                                            <span>{finding.detail}</span>
                                          </li>
                                        ))}
                                      </ul>
                                    </div>
                                  )}

                                  {completeData.final_conclusion.blast_radius && (
                                    <div className="feed-conclusion-section">
                                      <p className="feed-conclusion-title">影响面研判</p>
                                      <p className="feed-event-message">{completeData.final_conclusion.blast_radius.scope}</p>
                                      <p className="feed-event-message">依据：{completeData.final_conclusion.blast_radius.rationale}</p>
                                    </div>
                                  )}

                                  {completeData.final_conclusion.recommended_actions && completeData.final_conclusion.recommended_actions.length > 0 && (
                                    <div className="feed-conclusion-section">
                                      <p className="feed-conclusion-title">AI 建议动作</p>
                                      <ul className="feed-conclusion-list action-list">
                                        {completeData.final_conclusion.recommended_actions.map((action) => (
                                          <li key={action.id}>
                                            <strong>{action.title}（{formatActionPriority(action.priority)}）</strong>
                                            <span>{action.rationale}</span>
                                            <span>
                                              审批要求：{action.requiresApproval ? `需要（${action.gateStatus ?? 'UNKNOWN'}）` : '不需要'}
                                            </span>
                                            <ol>
                                              {action.steps.map((step, stepIndex) => (
                                                <li key={`${action.id}-step-${stepIndex}`}>{step}</li>
                                              ))}
                                            </ol>
                                          </li>
                                        ))}
                                      </ul>
                                    </div>
                                  )}

                                  {completeData.final_conclusion.contradictions && completeData.final_conclusion.contradictions.length > 0 && (
                                    <div className="feed-conclusion-section">
                                      <p className="feed-conclusion-title">冲突与待复核项</p>
                                      <ul className="feed-conclusion-list">
                                        {completeData.final_conclusion.contradictions.map((item, itemIndex) => (
                                          <li key={`contradiction-${itemIndex}`}>
                                            <span>{item.description}</span>
                                          </li>
                                        ))}
                                      </ul>
                                    </div>
                                  )}

                                  {completeData.final_conclusion.open_questions && completeData.final_conclusion.open_questions.length > 0 && (
                                    <div className="feed-conclusion-section">
                                      <p className="feed-conclusion-title">开放问题</p>
                                      <ul className="feed-conclusion-list">
                                        {completeData.final_conclusion.open_questions.map((question, questionIndex) => (
                                          <li key={`question-${questionIndex}`}>
                                            <span>{question}</span>
                                          </li>
                                        ))}
                                      </ul>
                                    </div>
                                  )}

                                  {completeData.final_conclusion.next_data_requests && completeData.final_conclusion.next_data_requests.length > 0 && (
                                    <div className="feed-conclusion-section">
                                      <p className="feed-conclusion-title">下一步取数建议</p>
                                      <ul className="feed-conclusion-list">
                                        {completeData.final_conclusion.next_data_requests.map((request, requestIndex) => (
                                          <li key={`${request.source}-${requestIndex}`}>
                                            <strong>{request.source}</strong>
                                            <span>{request.purpose}</span>
                                          </li>
                                        ))}
                                      </ul>
                                    </div>
                                  )}

                                  <span className="complete-meta">证据引用 {joinEvidenceRefs(completeData)}</span>
                                </>
                              )}
                            </div>
                          )}
                        </div>
                      </article>
                    );
                  })}
                </div>
              </section>
            );
          })
        )}
      </div>
    </section>
  );
}
