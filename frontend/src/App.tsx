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
import { TimelinePanel } from './components/TimelinePanel';
import {
  cueCooldownMs,
  playAudioCue,
  primeAudio,
  type AudioCue,
  type AudioPolicy
} from './audio-cues';
import { mapToAttackTactic, tacticDescription } from './attack-mapping';
import { ScenarioMode } from './types/unified-contract';
import type {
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
      analysis: result.analysis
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
  const [summary, setSummary] = useState<string>('No scenario executed yet.');
  const [analysisText, setAnalysisText] = useState<string>('Enterprise operations assessment is awaiting scenario execution.');
  const [latestThought, setLatestThought] = useState<string>('Waiting for enterprise scenario trigger...');
  const [latestAction, setLatestAction] = useState<string>('No operational actions executed.');
  const [progress, setProgress] = useState<number>(0);
  const [investigationSource, setInvestigationSource] = useState<string | null>(null);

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
    setSummary(result.summary);
    setAnalysisText(result.analysis?.text ?? result.summary);
    const primarySource = result.interactions[0]?.metadata.source ?? null;
    setSelectedSource(primarySource);
    setInvestigationSource(primarySource);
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

      const thoughtEvent = fallbackEvents.find((item) => item.type === 'thought');
      const actionEvent = fallbackEvents.find((item) => item.type === 'action');

      if (thoughtEvent) {
        setLatestThought(thoughtEvent.data.message);
      }

      if (actionEvent) {
        setLatestAction(actionEvent.data.message);
      }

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

  const handleStartStream = (): void => {
    primeAudio();
    setError(null);
    setStreamState('connecting');
    setTimelineEvents([]);
    setInteractions([]);
    setApprovalGate(null);
    setSummary('Streaming enterprise scenario execution...');
    setAnalysisText('Model analysis is warming up for this enterprise scenario.');
    setProgress(0);
    setLatestThought('Connecting to realtime stream...');
    setLatestAction('Awaiting first action event...');
    setSelectedSource(null);

    expectedCloseRef.current = false;
    receivedStreamEventRef.current = false;
    fallbackTriggeredRef.current = false;
    resetNoiseTrackers();

    closeStream();
    emitAudio('streamStart');

    eventSourceRef.current = subscribeToStream(
      config,
      (event) => {
        if (!receivedStreamEventRef.current) {
          receivedStreamEventRef.current = true;
          setStreamState('active');
        }

        appendTimelineEvent(event);

        if (event.type === 'thought') {
          setLatestThought(event.data.message);
          emitAudio('thought');
          return;
        }

        if (event.type === 'action') {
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
          setSummary(event.data.summary);
          setAnalysisText(event.data.analysis?.text ?? event.data.summary);
          setProgress(100);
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
          setError('Realtime stream unavailable. Switched to payload fallback.');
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

  const investigationInteraction = useMemo(() => {
    if (investigationSource === null) {
      return null;
    }

    return sortedInteractions.find((item) => item.metadata.source === investigationSource) ?? null;
  }, [investigationSource, sortedInteractions]);

  const attackInsights = useMemo(() => {
    const sourceItems = investigationInteraction ? [investigationInteraction] : sortedInteractions;

    return sourceItems.map((interaction) => {
      const tactic = mapToAttackTactic(interaction);
      return {
        source: interaction.metadata.source,
        tactic,
        detail: tacticDescription[tactic],
        score: interaction.risk.score
      };
    });
  }, [investigationInteraction, sortedInteractions]);

  return (
    <div
      className={`app-shell${nightShift ? ' night-mode' : ''}${reduceMotion || cognitivePolicy.animationIntensity === 'LOW' ? ' reduced-motion' : ''}${cognitivePolicy.compactMode ? ' compact-ui' : ''}`}
    >
      <header className="app-header">
        <div>
          <p className="kicker">QAX-AICC</p>
          <h1>Cyber Truck Enterprise Operations Surface</h1>
        </div>

        <div className="header-controls">
          <div className={`stream-indicator stream-${streamState}`}>
            Stream: {streamState.toUpperCase()}
          </div>

          <div className="settings-shell" ref={settingsShellRef}>
            <button
              type="button"
              className="settings-toggle"
              aria-haspopup="dialog"
              aria-expanded={isSettingsOpen}
              aria-controls="experience-controls-popup"
              onClick={() => setIsSettingsOpen((previous) => !previous)}
            >
              Settings
            </button>

            {isSettingsOpen && (
              <div className="settings-popover" id="experience-controls-popup" role="dialog" aria-label="Experience controls">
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

      <main className="main-stack">
        <section className="top-stack">
          <TopologyPanel
            targetAsset={config.targetAsset}
            interactions={sortedInteractions}
            selectedSource={selectedInteraction?.metadata.source ?? null}
            latestAction={latestAction}
            progress={progress}
            isStreaming={isStreaming}
            animationIntensity={cognitivePolicy.animationIntensity}
            compactMode={cognitivePolicy.compactMode}
            onSelectSource={(source) => {
              setSelectedSource(source);
              setInvestigationSource(source);
            }}
          />

          <section className="panel attack-panel">
            <h2 className="panel-title">Enterprise ATT&CK Mapping</h2>
            <div className="attack-list">
              {attackInsights.map((item) => (
                <article key={`${item.source}:${item.tactic}`} className="attack-item">
                  <div className="attack-header">
                    <strong>{item.source}</strong>
                    <span>{item.tactic}</span>
                  </div>
                  <p>{item.detail}</p>
                  <small>risk score: {item.score}</small>
                </article>
              ))}
            </div>
          </section>
        </section>

        <section className="middle-stack">
          <StatusPanel
            summary={summary}
            analysisText={analysisText}
            latestThought={latestThought}
            latestAction={latestAction}
            progress={progress}
            approvalGate={approvalGate}
            interactionsCount={sortedInteractions.length}
            streamState={streamState}
          />

          <TimelinePanel
            events={timelineEvents}
            maxItems={cognitivePolicy.maxTimelineItems}
            compactMode={cognitivePolicy.compactMode}
          />

          <EvidencePanel
            interactions={sortedInteractions}
            maxCards={cognitivePolicy.maxEvidenceCards}
            compactMode={cognitivePolicy.compactMode}
          />
        </section>

        <section className="bottom-stack">
          <ScenarioControls
            config={config}
            isLoading={isLoading}
            isStreaming={isStreaming}
            onChange={setConfig}
            onRunOnce={() => void runOnce(false)}
            onStartStream={handleStartStream}
            onStopStream={handleStopStream}
          />

          <section className="panel drilldown-panel-v2">
            <h2 className="panel-title">Enterprise Investigation Drilldown</h2>
            {investigationInteraction ? (
              <>
                <p>
                  Investigation active for <strong>{investigationInteraction.metadata.source}</strong> on{' '}
                  <strong>{config.targetAsset}</strong>
                </p>
                <p>{investigationInteraction.status.message}</p>
                <p>trace: {investigationInteraction.trace.traceId}</p>
              </>
            ) : (
              <p>Click any topology node to start enterprise investigation drilldown.</p>
            )}
          </section>
        </section>
      </main>
    </div>
  );
}
