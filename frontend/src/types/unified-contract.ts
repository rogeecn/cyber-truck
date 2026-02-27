export type RiskLevel = 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW' | 'INFO' | 'CLEAN';

export type EvidenceType = 'TRAFFIC' | 'HOST_BEHAVIOR' | 'CONFIGURATION' | 'POLICY_HIT' | 'VULNERABILITY';

export type SubjectType = 'IP' | 'HOSTNAME' | 'FILE' | 'PROCESS' | 'RULE';

export interface UnifiedMetadata {
  source: string;
  timestamp: string;
  queryContext: {
    taskId: string;
    requesterAgentId: string;
    params: Record<string, unknown>;
  };
}

export interface UnifiedEvidence {
  type: EvidenceType;
  subject: {
    id: string;
    type: SubjectType;
    details: Record<string, unknown>;
  };
  content: {
    originalLog?: string;
    normalizedData: Record<string, unknown>;
  };
}

export interface UnifiedRisk {
  level: RiskLevel;
  score: number;
  confidence: number;
  factors: string[];
}

export interface UnifiedTrace {
  traceId: string;
  spanId: string;
  parentSpanId?: string;
  callChain: string[];
}

export interface UnifiedVisualHint {
  renderType: 'ALERT' | 'GRAPH_NODE' | 'TIMELINE_EVENT' | 'LOG_STREAM';
  color?: string;
  icon?: string;
  animation?: 'PULSE' | 'FLASH' | 'NONE';
  description: string;
}

export type InteractionPhase = 'COLLECT' | 'CORRELATE' | 'ASSESS' | 'RECOMMEND' | 'COMPLETE';

export type InteractionState =
  | 'SCANNING'
  | 'FOUND'
  | 'BENIGN'
  | 'MITIGATED'
  | 'PENDING_APPROVAL'
  | 'REJECTED'
  | 'FAILED';

export interface UnifiedStatus {
  phase: InteractionPhase;
  state: InteractionState;
  message: string;
  updatedAt: string;
}

export interface UnifiedInteractionResponse {
  metadata: UnifiedMetadata;
  evidence: UnifiedEvidence;
  risk: UnifiedRisk;
  trace: UnifiedTrace;
  visual_hint: UnifiedVisualHint;
  status: UnifiedStatus;
}

export const ScenarioMode = {
  POSITIVE: 'POSITIVE',
  NEGATIVE: 'NEGATIVE'
} as const;

export type ScenarioMode = typeof ScenarioMode[keyof typeof ScenarioMode];

export type ScenarioId =
  | 'ACUTE_0DAY_BLOCK'
  | 'ACUTE_0DAY_PENDING_APPROVAL'
  | 'SYSTEM_VULN_CHECK'
  | 'ACUTE_0DAY_CVE_INTAKE';

export type ApprovalStatus = 'NOT_REQUIRED' | 'PENDING' | 'APPROVED' | 'REJECTED';

export type ApprovalDecision = 'APPROVE' | 'REJECT';

export interface ApprovalGate {
  required: boolean;
  status: ApprovalStatus;
  reason: string;
  action: 'BLOCK' | 'OBSERVE' | 'NONE';
  approver?: string;
  decidedAt?: string;
}

export interface MockScenarioConfig {
  scenarioId: ScenarioId;
  mode: ScenarioMode;
  targetAsset: string;
  decision?: ApprovalDecision;
}

export interface ScenarioAnalysis {
  source: 'MOCK' | 'MODEL';
  model: string;
  text: string;
  generatedAt: string;
  confidence?: number;
  fallback?: boolean;
  errorCode?: string;
}

export interface ConclusionEvidenceRef {
  source: string;
  taskId?: string;
  traceId?: string;
  spanId?: string;
}

export interface ConclusionKeyFinding {
  title: string;
  detail: string;
  evidence_refs: ConclusionEvidenceRef[];
}

export interface ConclusionContradiction {
  description: string;
  evidence_refs: ConclusionEvidenceRef[];
}

export interface ConclusionBlastRadius {
  scope: string;
  rationale: string;
  evidence_refs: ConclusionEvidenceRef[];
}

export interface ConclusionRecommendedAction {
  id: string;
  title: string;
  priority: 'P0' | 'P1' | 'P2';
  requiresApproval: boolean;
  gateStatus?: ApprovalStatus;
  steps: string[];
  rationale: string;
  evidence_refs: ConclusionEvidenceRef[];
}

export interface ConclusionNextDataRequest {
  source: string;
  params: Record<string, unknown>;
  purpose: string;
  evidence_refs?: ConclusionEvidenceRef[];
}

export interface FinalConclusion {
  summary: string;
  explanation: string;
  verdict: 'HIGH_RISK' | 'MEDIUM_RISK' | 'LOW_RISK' | 'NEEDS_REVIEW';
  confidence?: number;
  key_findings?: ConclusionKeyFinding[];
  contradictions?: ConclusionContradiction[];
  blast_radius?: ConclusionBlastRadius;
  recommended_actions?: ConclusionRecommendedAction[];
  next_data_requests?: ConclusionNextDataRequest[];
  open_questions?: string[];
}

export interface ScenarioResult {
  scenarioId: ScenarioId;
  mode: ScenarioMode;
  targetAsset: string;
  interactions: UnifiedInteractionResponse[];
  approvalGate: ApprovalGate;
  summary: string;
  analysis?: ScenarioAnalysis;
  final_conclusion?: FinalConclusion;
}

export type StreamEventType = 'thought' | 'action' | 'progress' | 'evidence' | 'complete';

export interface StreamEventBase<TType extends StreamEventType, TData extends object> {
  id: string;
  type: TType;
  timestamp: string;
  traceId: string;
  data: TData;
}

export interface ThoughtData {
  agent?: string;
  message: string;
  scenarioId?: ScenarioId;
  mode?: ScenarioMode;
}

export interface ActionData {
  source?: string;
  message: string;
  taskId?: string;
  phase?: InteractionPhase;
  streamChannel?: 'analysis';
  partialText?: string;
}

export interface ProgressData {
  value: number;
  phase?: InteractionPhase;
  message?: string;
}

export type ThoughtStreamEvent = StreamEventBase<'thought', ThoughtData>;

export type ActionStreamEvent = StreamEventBase<'action', ActionData>;

export type ProgressStreamEvent = StreamEventBase<'progress', ProgressData>;

export interface EvidenceData {
  source?: string;
  state?: InteractionState;
  riskLevel?: RiskLevel;
  riskScore?: number;
  visualHint?: UnifiedVisualHint;
  interaction?: UnifiedInteractionResponse;
}

export interface CompleteData {
  summary: string;
  approvalGate: ApprovalGate;
  scenarioId: ScenarioId;
  mode: ScenarioMode;
  targetAsset: string;
  interactionsCount: number;
  analysis?: ScenarioAnalysis;
  final_conclusion?: FinalConclusion;
  final_conclusion_text?: string;
}
export type EvidenceStreamEvent = StreamEventBase<'evidence', EvidenceData>;

export type CompleteStreamEvent = StreamEventBase<'complete', CompleteData>;

export type ScenarioStreamEvent =
  | ThoughtStreamEvent
  | ActionStreamEvent
  | ProgressStreamEvent
  | EvidenceStreamEvent
  | CompleteStreamEvent;
