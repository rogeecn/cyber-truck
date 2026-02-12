import type { CSSProperties, JSX } from 'react';
import type {
  InteractionState,
  RiskLevel,
  UnifiedInteractionResponse
} from '../types/unified-contract';

interface TopologyPanelProps {
  targetAsset: string;
  interactions: UnifiedInteractionResponse[];
  selectedSource: string | null;
  latestAction: string;
  progress: number;
  isStreaming: boolean;
  animationIntensity: 'HIGH' | 'MEDIUM' | 'LOW';
  compactMode: boolean;
  onSelectSource: (source: string) => void;
  showDrilldown?: boolean;
  showFootnote?: boolean;
  showTitle?: boolean;
  bare?: boolean;
}

interface TopologyNodeView {
  source: string;
  riskLevel: RiskLevel;
  state: InteractionState;
  x: number;
  y: number;
}

function getRiskColor(level: RiskLevel): string {
  if (level === 'CRITICAL') return '#ff3b5f';
  if (level === 'HIGH') return '#ff6b4a';
  if (level === 'MEDIUM') return '#ffa94d';
  if (level === 'LOW') return '#80d4ff';
  if (level === 'INFO') return '#67e8f9';
  return '#5cffbd';
}

function buildNodes(interactions: UnifiedInteractionResponse[]): TopologyNodeView[] {
  const total = interactions.length;
  return interactions.map((interaction, index) => {
    const angle = total === 1 ? -Math.PI / 2 : (-Math.PI / 2) + (index / total) * Math.PI * 2;
    const radius = 34;
    return {
      source: interaction.metadata.source,
      riskLevel: interaction.risk.level,
      state: interaction.status.state,
      x: 50 + Math.cos(angle) * radius,
      y: 50 + Math.sin(angle) * radius
    };
  });
}

export function TopologyPanel({
  targetAsset,
  interactions,
  selectedSource,
  latestAction,
  progress,
  isStreaming,
  animationIntensity,
  compactMode,
  onSelectSource,
  showDrilldown = true,
  showFootnote = true,
  showTitle = true,
  bare = false
}: TopologyPanelProps): JSX.Element {
  const nodes = buildNodes(interactions);
  const selectedInteraction = selectedSource !== null
    ? interactions.find((item) => item.metadata.source === selectedSource) ?? null
    : interactions[0] ?? null;
  const selectedNodeSource = selectedInteraction?.metadata.source ?? null;

  return (
    <section className={`${bare ? 'topology-shell-bare' : `panel topology-panel${compactMode ? ' compact-mode' : ''}`}`}>
      {showTitle && <h2 className="panel-title">TOPOLOGY</h2>}

      <div className={`topology-stage${isStreaming ? ' is-streaming' : ''} intensity-${animationIntensity.toLowerCase()}`}>
        <svg className="beam-svg" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          {nodes.map((node) => (
            <line
              key={`beam-${node.source}`}
              x1="50"
              y1="50"
              x2={node.x}
              y2={node.y}
              className="beam-line"
            />
          ))}
        </svg>

        <div className="topology-core" role="img" aria-label={`target asset ${targetAsset}`}>
          <span className="core-label">{targetAsset}</span>
          <span className="core-sub">TARGET SERVICE</span>
        </div>

        {nodes.map((node) => {
          const selected = selectedNodeSource === node.source;
          const color = getRiskColor(node.riskLevel);
          const style: CSSProperties = {
            left: `${node.x}%`,
            top: `${node.y}%`,
            borderColor: color,
            boxShadow: selected
              ? `0 0 0 1px ${color}, 0 0 18px ${color}`
              : `0 0 12px ${color}66`
          };

          return (
            <button
              key={node.source}
              type="button"
              className={`topology-node${selected ? ' active' : ''}`}
              style={style}
              onClick={() => onSelectSource(node.source)}
            >
              <span className="node-source">{node.source}</span>
              <span className="node-state">{node.state}</span>
            </button>
          );
        })}
      </div>

      {showFootnote && (
        <div className="topology-footnote">
          <span>进度: {progress}%</span>
          {!compactMode && <span>{latestAction}</span>}
        </div>
      )}

      {showDrilldown && (
        <div className={`drilldown-panel${selectedInteraction ? ' active' : ''}`}>
          {selectedInteraction ? (
            <>
              <h3>{selectedInteraction.metadata.source} 钻取分析</h3>

              <p>{selectedInteraction.status.message}</p>
              <div className="drilldown-grid">
                <span>风险值</span>
                <strong>
                  {selectedInteraction.risk.level} / {selectedInteraction.risk.score}
                </strong>
                <span>阶段</span>
                <strong>{selectedInteraction.status.phase}</strong>
                <span>追踪ID</span>
                <strong>{selectedInteraction.trace.traceId}</strong>
              </div>
            </>
          ) : (
            <p>请点击拓扑节点查看详情。</p>
          )}
        </div>
      )}
    </section>
  );
}
