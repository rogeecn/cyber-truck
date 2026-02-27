import { useCallback, useEffect, useMemo, useRef, useState, type JSX } from 'react';
import { subscribeToStream, triggerScenario } from './api/client';
import { ScenarioControls } from './components/ScenarioControls';
import {
  ExperienceControls,
  type CognitiveLoadPolicy
} from './components/ExperienceControls';
import { TopologyPanel } from './components/TopologyPanel';
import { StatusPanel } from './components/StatusPanel';
import { EvidencePanel } from './components/EvidencePanel';
import {
  cueCooldownMs,
  playAudioCue,
  primeAudio,
  type AudioCue,
  type AudioPolicy
} from './audio-cues';
import { ScenarioMode } from './types/unified-contract';
import type {
  ActionStreamEvent,
  ApprovalGate,
  EvidenceStreamEvent,
  MockScenarioConfig,
  ScenarioResult,
  ScenarioStreamEvent,
  UnifiedInteractionResponse
} from './types/unified-contract';
import './App.css';

function upsertInteraction(
  current: UnifiedInteractionResponse[],
  nextInteraction: UnifiedInteractionResponse
): UnifiedInteractionResponse[] {
  const index = current.findIndex((item) => item.metadata.source === nextInteraction.metadata.source);

  if (index === -1) {
    return [...current, nextInteraction];
  }

  const copy = [...current];
  copy[index] = nextInteraction;
  return copy;
}

function buildFallbackEvents(result: ScenarioResult): ScenarioStreamEvent[] {
  const traceId = result.interactions[0]?.trace.traceId ?? `trace-${Date.now().toString(16)}`;
  const now = Date.now();

  const events: ScenarioStreamEvent[] = [
    {
      id: `${traceId}-fallback-thought`,
      type: 'thought',
      timestamp: new Date(now).toISOString(),
      traceId,
      data: {
        message: `Payload fallback engaged for ${result.scenarioId} on ${result.targetAsset}`,
        scenarioId: result.scenarioId,
        mode: result.mode
      }
    }
  ];


  result.interactions.forEach((interaction, index) => {
    const offset = (index + 1) * 300;

    events.push({
      id: `${traceId}-fallback-action-${index}`,
      type: 'action',
      timestamp: new Date(now + offset).toISOString(),
      traceId,
      data: {
        source: interaction.metadata.source,
        message: `Fetched ${interaction.metadata.source} interaction payload`,
        taskId: interaction.metadata.queryContext.taskId,
        phase: interaction.status.phase
      }
    });

    events.push({
      id: `${traceId}-fallback-evidence-${index}`,
      type: 'evidence',
      timestamp: new Date(now + offset + 100).toISOString(),
      traceId,
      data: {
        source: interaction.metadata.source,
        state: interaction.status.state,
        riskLevel: interaction.risk.level,
        riskScore: interaction.risk.score,
        visualHint: interaction.visual_hint,
        interaction
      }
    });

    events.push({
      id: `${traceId}-fallback-progress-${index}`,
      type: 'progress',
      timestamp: new Date(now + offset + 200).toISOString(),
      traceId,
      data: {
        value: Math.round(((index + 1) / result.interactions.length) * 100),
        phase: interaction.status.phase,
        message: `${interaction.metadata.source} synced`
      }
    });
  });

  events.push({
    id: `${traceId}-fallback-complete`,
    type: 'complete',
    timestamp: new Date(now + 2000).toISOString(),
    traceId,
    data: {
      summary: result.summary,
      approvalGate: result.approvalGate,
      scenarioId: result.scenarioId,
      mode: result.mode,
      targetAsset: result.targetAsset,
      interactionsCount: result.interactions.length,
      analysis: result.analysis,
      final_conclusion: result.final_conclusion
    }
  });

  return events;
}

function getEventSignature(event: ScenarioStreamEvent): string {
  if (event.type === 'thought') {
    return `thought:${event.data.message}`;
  }

  if (event.type === 'action') {
    return `action:${event.data.message}`;
  }

  if (event.type === 'progress') {
    return `progress:${event.data.value}`;
  }

  if (event.type === 'evidence') {
    const source = event.data.source ?? 'UNKNOWN';
    const state = event.data.state ?? 'N/A';
    return `evidence:${source}:${state}`;
  }

  return event.id;
}

function getEventTimestamp(event: ScenarioStreamEvent): number {
  const parsed = Date.parse(event.timestamp);
  return Number.isNaN(parsed) ? Date.now() : parsed;
}

type StreamState = 'idle' | 'connecting' | 'active';

export default function App(): JSX.Element {
  const [config, setConfig] = useState<MockScenarioConfig>({
    scenarioId: 'ACUTE_0DAY_BLOCK',
    mode: ScenarioMode.POSITIVE,
    targetAsset: 'corp-app-gateway-01'
  });

  const [interactions, setInteractions] = useState<UnifiedInteractionResponse[]>([]);
  const [timelineEvents, setTimelineEvents] = useState<ScenarioStreamEvent[]>([]);
  const [approvalGate, setApprovalGate] = useState<ApprovalGate | null>(null);
  const [summary, setSummary] = useState<string>('尚未执行场景。');
  const [latestAction, setLatestAction] = useState<string>('尚无执行动作。');
  const [progress, setProgress] = useState<number>(0);
  const [analysisCompletedTick, setAnalysisCompletedTick] = useState<number>(0);

  const [streamState, setStreamState] = useState<StreamState>('idle');
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const defaultNightShift = useMemo(() => {
    const hour = new Date().getHours();
    return hour >= 22 || hour < 7;
  }, []);

  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);
  const [emergencyMute, setEmergencyMute] = useState<boolean>(false);
  const [headphoneMode, setHeadphoneMode] = useState<boolean>(false);
  const [nightShift, setNightShift] = useState<boolean>(defaultNightShift);
  const [reduceMotion, setReduceMotion] = useState<boolean>(false);
  const [selectedSource, setSelectedSource] = useState<string | null>(null);
  const [isSettingsOpen, setIsSettingsOpen] = useState<boolean>(false);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);

  const [cognitivePolicy, setCognitivePolicy] = useState<CognitiveLoadPolicy>({
    maxTimelineItems: 36,
    maxEvidenceCards: 6,
    animationIntensity: 'MEDIUM',
    compactMode: false
  });

  const eventSourceRef = useRef<EventSource | null>(null);
  const settingsShellRef = useRef<HTMLDivElement | null>(null);
  const expectedCloseRef = useRef<boolean>(false);
  const receivedStreamEventRef = useRef<boolean>(false);
  const fallbackTriggeredRef = useRef<boolean>(false);

  const lastEventSignatureRef = useRef<Map<string, number>>(new Map());
  const lastCueAtRef = useRef<Record<AudioCue, number>>({
    streamStart: 0,
    thought: 0,
    action: 0,
    scan: 0,
    evidence: 0,
    alert: 0,
    success: 0,
    error: 0,
    stop: 0
  });

  const audioPolicyRef = useRef<AudioPolicy>({
    soundEnabled: true,
    emergencyMute: false,
    headphoneMode: false,
    nightShift: defaultNightShift
  });

  const cognitivePolicyRef = useRef<CognitiveLoadPolicy>(cognitivePolicy);

  const isStreaming = streamState === 'connecting' || streamState === 'active';

  const audioPolicy = useMemo<AudioPolicy>(() => {
    return {
      soundEnabled,
      emergencyMute,
      headphoneMode,
      nightShift
    };
  }, [emergencyMute, headphoneMode, nightShift, soundEnabled]);

  useEffect(() => {
    audioPolicyRef.current = audioPolicy;
  }, [audioPolicy]);

  useEffect(() => {
    cognitivePolicyRef.current = cognitivePolicy;
  }, [cognitivePolicy]);

  useEffect(() => {
    const previousBodyOverflow = document.body.style.overflow;
    const previousHtmlOverflow = document.documentElement.style.overflow;

    document.body.style.overflow = 'hidden';
    document.documentElement.style.overflow = 'hidden';

    return () => {
      document.body.style.overflow = previousBodyOverflow;
      document.documentElement.style.overflow = previousHtmlOverflow;
    };
  }, []);

  useEffect(() => {
    const handleFullscreenChange = () => {
      setIsFullscreen(document.fullscreenElement !== null);
    };

    document.addEventListener('fullscreenchange', handleFullscreenChange);

    return () => {
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
    };
  }, []);

  const toggleFullscreen = useCallback(async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      setError('全屏切换失败，请检查浏览器权限。');
    }
  }, []);

  const closeStream = useCallback((): void => {
    if (eventSourceRef.current) {
      eventSourceRef.current.close();
      eventSourceRef.current = null;
    }
  }, []);

  const resetNoiseTrackers = useCallback((): void => {
    lastEventSignatureRef.current.clear();
  }, []);

  const emitAudio = useCallback((cue: AudioCue): void => {
    const policy = audioPolicyRef.current;
    if (!policy.soundEnabled || policy.emergencyMute) {
      return;
    }

    const now = Date.now();
    const cooldown = cueCooldownMs[cue];
    if (now - lastCueAtRef.current[cue] < cooldown) {
      return;
    }

    lastCueAtRef.current[cue] = now;
    playAudioCue(cue, policy);
  }, []);

  const shouldAppendTimelineEvent = useCallback((event: ScenarioStreamEvent): boolean => {
    if (event.type === 'complete') {
      return true;
    }

    const signature = getEventSignature(event);
    const now = getEventTimestamp(event);
    const store = lastEventSignatureRef.current;

    const policy = cognitivePolicyRef.current;
    const compactBoost = policy.compactMode ? 1.35 : 1;

    let dedupeWindow = 1200;
    if (event.type === 'progress') {
      dedupeWindow = 2000;
    } else if (event.type === 'evidence') {
      dedupeWindow = 2500;
    }

    dedupeWindow = Math.round(dedupeWindow * compactBoost);

    const previous = store.get(signature);
    if (previous !== undefined && now - previous < dedupeWindow) {
      return false;
    }

    store.set(signature, now);

    if (store.size > 420) {
      let toRemove = store.size - 320;
      for (const key of store.keys()) {
        store.delete(key);
        toRemove -= 1;
        if (toRemove <= 0) {
          break;
        }
      }
    }

    return true;
  }, []);

  const appendTimelineEvent = useCallback((event: ScenarioStreamEvent): void => {
    if (!shouldAppendTimelineEvent(event)) {
      return;
    }

    const maxStored = Math.max(cognitivePolicyRef.current.maxTimelineItems * 4, 40);

    setTimelineEvents((previous) => {
      const next = [...previous, event];
      return next.length > maxStored ? next.slice(next.length - maxStored) : next;
    });
  }, [shouldAppendTimelineEvent]);

  useEffect(() => {
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    const handleChange = (event: MediaQueryListEvent): void => {
      setReduceMotion(event.matches);
    };

    setReduceMotion(media.matches);
    media.addEventListener('change', handleChange);

    return () => {
      media.removeEventListener('change', handleChange);
    };
  }, []);

  useEffect(() => {
    return () => {
      expectedCloseRef.current = true;
      closeStream();
    };
  }, [closeStream]);

  useEffect(() => {
    if (!isSettingsOpen) {
      return;
    }

    const handlePointerDown = (event: PointerEvent): void => {
      if (settingsShellRef.current?.contains(event.target as Node)) {
        return;
      }

      setIsSettingsOpen(false);
    };

    const handleEscape = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        setIsSettingsOpen(false);
      }
    };

    window.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('keydown', handleEscape);

    return () => {
      window.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('keydown', handleEscape);
    };
  }, [isSettingsOpen]);

  useEffect(() => {
    if (selectedSource === null) {
      if (interactions.length > 0) {
        setSelectedSource(interactions[0].metadata.source);
      }
      return;
    }

    const stillExists = interactions.some((item) => item.metadata.source === selectedSource);
    if (!stillExists) {
      setSelectedSource(interactions[0]?.metadata.source ?? null);
    }
  }, [interactions, selectedSource]);

  const applyScenarioResult = (result: ScenarioResult): void => {
    setInteractions(result.interactions);
    setApprovalGate(result.approvalGate);
    setSummary(result.final_conclusion?.explanation ?? result.summary);
    const primarySource = result.interactions[0]?.metadata.source ?? null;
    setSelectedSource(primarySource);
  };

  const runOnce = async (isFallbackFromStream: boolean = false): Promise<void> => {
    if (!isFallbackFromStream) {
      primeAudio();
      setError(null);
      emitAudio('streamStart');
    }

    setIsLoading(true);

    try {
      const result = await triggerScenario(config);
      applyScenarioResult(result);
      resetNoiseTrackers();
      setTimelineEvents([]);

      const fallbackEvents = buildFallbackEvents(result);
      fallbackEvents.forEach((event) => {
        appendTimelineEvent(event);
      });
      setProgress(100);

      const actionEvent = fallbackEvents.find((item) => item.type === 'action');

      if (actionEvent) {
        setLatestAction(actionEvent.data.message);
      }

      setAnalysisCompletedTick(Date.now());
      emitAudio(result.approvalGate.action === 'BLOCK' ? 'success' : 'evidence');
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : 'Failed to execute scenario payload request.'
      );
      emitAudio('error');
    } finally {
      setIsLoading(false);
    }
  };

  const handleStopStream = (): void => {
    expectedCloseRef.current = true;
    setStreamState('idle');
    closeStream();
    emitAudio('stop');
  };

  const handleStartStream = (overrideConfig?: MockScenarioConfig): void => {
    const runtimeConfig = overrideConfig ?? config;

    if (overrideConfig !== undefined) {
      setConfig(overrideConfig);
    }

    primeAudio();
    setError(null);
    setStreamState('connecting');
    setTimelineEvents([]);
    setInteractions([]);
    setApprovalGate(null);
    setSummary('正在启动企业场景实时流...');
    setProgress(0);
    setLatestAction('等待第一个执行动作...');
    setSelectedSource(null);
    setAnalysisCompletedTick(0);

    expectedCloseRef.current = false;
    receivedStreamEventRef.current = false;
    fallbackTriggeredRef.current = false;
    resetNoiseTrackers();

    closeStream();
    emitAudio('streamStart');

    eventSourceRef.current = subscribeToStream(
      runtimeConfig,
      (event) => {
        if (!receivedStreamEventRef.current) {
          receivedStreamEventRef.current = true;
          setStreamState('active');
        }

        const isAnalysisAction = event.type === 'action' && (event as ActionStreamEvent).data.streamChannel === 'analysis';
        if (!isAnalysisAction) {
          appendTimelineEvent(event);
        }

        if (event.type === 'thought') {
          emitAudio('thought');
          return;
        }

        if (event.type === 'action') {
          if (event.data.streamChannel === 'analysis') {
            const partialText = event.data.partialText ?? event.data.message;
            if (partialText.length > 0) {
              setSummary(partialText);
            }
            setLatestAction('模型分析流式输出中...');
            return;
          }

          setLatestAction(event.data.message);
          emitAudio('action');
          return;
        }

        if (event.type === 'progress') {
          const value = Math.max(0, Math.min(100, Number(event.data.value)));
          setProgress(value);
          if (value > 0 && value < 100) {
            emitAudio('scan');
          }
          return;
        }

        if (event.type === 'evidence') {
          const evidenceEvent: EvidenceStreamEvent = event;
          const interaction = evidenceEvent.data.interaction;
          if (interaction !== undefined) {
            setInteractions((previous) => upsertInteraction(previous, interaction));
            setSelectedSource((previous) => previous ?? interaction.metadata.source);
          }

          const level = evidenceEvent.data.riskLevel;
          if (level === 'CRITICAL' || level === 'HIGH') {
            emitAudio('alert');
          } else {
            emitAudio('evidence');
          }
          return;
        }

        if (event.type === 'complete') {
          setApprovalGate(event.data.approvalGate);
          // 不覆盖 summary，保留流式分析文本（final_conclusion_text 已在 action 事件中流式更新）
          // 只保留完整数据用于其他功能（如钻取面板）
          setProgress(100);
          setAnalysisCompletedTick(Date.now());
          expectedCloseRef.current = true;
          setStreamState('idle');
          closeStream();
          emitAudio(event.data.approvalGate.action === 'BLOCK' ? 'success' : 'evidence');
        }
      },
      () => {
        const expectedClose = expectedCloseRef.current;
        setStreamState('idle');
        closeStream();

        if (expectedClose) {
          return;
        }

        if (!fallbackTriggeredRef.current) {
          fallbackTriggeredRef.current = true;
          setError('实时流不可用，已自动切换到 MOCK 回退流。');
          emitAudio('error');
          void runOnce(true);
        }
      }
    );
  };

  const sortedInteractions = useMemo(() => {
    return [...interactions].sort((left, right) =>
      left.metadata.timestamp.localeCompare(right.metadata.timestamp)
    );
  }, [interactions]);

  const selectedInteraction = useMemo(() => {
    if (selectedSource === null) {
      return sortedInteractions[0] ?? null;
    }

    return sortedInteractions.find((item) => item.metadata.source === selectedSource) ?? null;
  }, [selectedSource, sortedInteractions]);

  return (
    <div
      className={`app-shell${nightShift ? ' night-mode' : ''}${reduceMotion || cognitivePolicy.animationIntensity === 'LOW' ? ' reduced-motion' : ''}${cognitivePolicy.compactMode ? ' compact-ui' : ''}`}
    >
      <header className="app-header">
        <div className="app-title-group">
          <h1>AICC</h1>
        </div>

        <div className="header-controls">
          <button
            type="button"
            className="fullscreen-btn"
            onClick={() => void toggleFullscreen()}
            aria-label={isFullscreen ? '退出全屏' : '进入全屏'}
          >
            {isFullscreen ? '退出全屏' : '全屏'}
          </button>

          <div className="settings-shell" ref={settingsShellRef}>
            <button
              type="button"
              className="settings-toggle"
              aria-haspopup="dialog"
              aria-expanded={isSettingsOpen}
              aria-controls="experience-controls-popup"
              onClick={() => setIsSettingsOpen((previous) => !previous)}
            >
              设置
            </button>

            {isSettingsOpen && (
              <div className="settings-popover" id="experience-controls-popup" role="dialog" aria-label="体验设置">
                <ExperienceControls
                  soundEnabled={soundEnabled}
                  emergencyMute={emergencyMute}
                  headphoneMode={headphoneMode}
                  nightShift={nightShift}
                  reduceMotion={reduceMotion}
                  policy={cognitivePolicy}
                  onToggleSound={() => {
                    primeAudio();
                    setSoundEnabled((previous) => !previous);
                  }}
                  onToggleEmergencyMute={() => setEmergencyMute((previous) => !previous)}
                  onToggleHeadphoneMode={() => setHeadphoneMode((previous) => !previous)}
                  onToggleNightShift={() => setNightShift((previous) => !previous)}
                  onToggleReduceMotion={() => setReduceMotion((previous) => !previous)}
                  onPolicyChange={setCognitivePolicy}
                />
              </div>
            )}
          </div>
        </div>
      </header>

      {error && <div className="panel error-panel">{error}</div>}

      <main className="main-layout">
        <section className="feed-area">
          <div className="feed-main-slot">
            <EvidencePanel
              streamState={streamState}
              timelineEvents={timelineEvents}
              compactMode={cognitivePolicy.compactMode}
              analysisCompletedTick={analysisCompletedTick}
            />
          </div>

          <div className="feed-control-slot">
            <ScenarioControls
              config={config}
              isLoading={isLoading}
              isStreaming={isStreaming}
              onChange={setConfig}
              onStartStream={handleStartStream}
              onStopStream={handleStopStream}
            />
          </div>
        </section>

        <section className="topology-area">
          <div className="topology-upper">
            <TopologyPanel
              targetAsset={config.targetAsset}
              interactions={sortedInteractions}
              selectedSource={selectedInteraction?.metadata.source ?? null}
              latestAction={latestAction}
              progress={progress}
              isStreaming={isStreaming}
              animationIntensity={cognitivePolicy.animationIntensity}
              compactMode={cognitivePolicy.compactMode}
              bare={true}
              showTitle={false}
              showFootnote={false}
              showDrilldown={false}
              onSelectSource={(source) => {
                setSelectedSource(source);
              }}
            />

            {selectedInteraction && (
              <section className="panel drilldown-panel topology-drilldown-overlay active">
                <h2 className="panel-title">钻取分析</h2>
                <p className="drilldown-main-line">
                  数据源 <strong>{selectedInteraction.metadata.source}</strong> 已关联目标资产 <strong>{config.targetAsset}</strong>
                </p>
                <p>{selectedInteraction.status.message}</p>
                <div className="drilldown-grid">
                  <span>风险值</span>
                  <strong>{selectedInteraction.risk.level} / {selectedInteraction.risk.score}</strong>
                  <span>阶段</span>
                  <strong>{selectedInteraction.status.phase}</strong>
                  <span>追踪ID</span>
                  <strong>{selectedInteraction.trace.traceId}</strong>
                </div>
              </section>
            )}
          </div>

          <div className="topology-status-fixed">
            <StatusPanel
              summary={summary}
              progress={progress}
              approvalGate={approvalGate}
              interactionsCount={sortedInteractions.length}
              streamState={streamState}
            />
          </div>
        </section>
      </main>
    </div>
  );
}
