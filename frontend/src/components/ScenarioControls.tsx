import type { JSX } from 'react';
import type {
  ApprovalDecision,
  MockScenarioConfig,
  ScenarioId,
  ScenarioMode
} from '../types/unified-contract';

interface ScenarioControlsProps {
  config: MockScenarioConfig;
  isLoading: boolean;
  isStreaming: boolean;
  onChange: (config: MockScenarioConfig) => void;
  onRunOnce: () => void;
  onStartStream: () => void;
  onStopStream: () => void;
}

const scenarioOptions: ScenarioId[] = [
  'ACUTE_0DAY_BLOCK',
  'ACUTE_0DAY_PENDING_APPROVAL',
  'ACUTE_0DAY_CVE_INTAKE',
  'SYSTEM_VULN_CHECK'
];

const modeOptions: ScenarioMode[] = ['POSITIVE', 'NEGATIVE'];

const decisionOptions: Array<ApprovalDecision | ''> = ['', 'APPROVE', 'REJECT'];

export function ScenarioControls({
  config,
  isLoading,
  isStreaming,
  onChange,
  onRunOnce,
  onStartStream,
  onStopStream
}: ScenarioControlsProps): JSX.Element {
  const setField = <TField extends keyof MockScenarioConfig>(field: TField, value: MockScenarioConfig[TField]): void => {
    onChange({ ...config, [field]: value });
  };

  return (
    <section className="panel control-panel">
      <h2 className="panel-title">Enterprise Scenario Control</h2>

      <div className="control-grid">
        <label className="control-group">
          <span>Scenario</span>
          <select
            value={config.scenarioId}
            onChange={(event) => setField('scenarioId', event.target.value as ScenarioId)}
            disabled={isLoading || isStreaming}
          >
            {scenarioOptions.map((scenarioId) => (
              <option key={scenarioId} value={scenarioId}>
                {scenarioId}
              </option>
            ))}
          </select>
        </label>

        <label className="control-group">
          <span>Mode</span>
          <select
            value={config.mode}
            onChange={(event) => setField('mode', event.target.value as ScenarioMode)}
            disabled={isLoading || isStreaming}
          >
            {modeOptions.map((mode) => (
              <option key={mode} value={mode}>
                {mode}
              </option>
            ))}
          </select>
        </label>

        <label className="control-group">
          <span>Target Service / Asset</span>
          <input
            type="text"
            value={config.targetAsset}
            onChange={(event) => setField('targetAsset', event.target.value)}
            disabled={isLoading || isStreaming}
          />
        </label>

        <label className="control-group">
          <span>Decision</span>
          <select
            value={config.decision ?? ''}
            onChange={(event) => {
              const decisionValue = event.target.value as ApprovalDecision | '';
              setField('decision', decisionValue === '' ? undefined : decisionValue);
            }}
            disabled={isLoading || isStreaming}
          >
            {decisionOptions.map((decision) => (
              <option key={decision || 'NONE'} value={decision}>
                {decision || 'NONE'}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="control-actions">
        <button
          type="button"
          className="trigger-btn"
          onClick={onRunOnce}
          disabled={isLoading || isStreaming}
        >
          {isLoading ? 'Running...' : 'Run Payload Once'}
        </button>

        {!isStreaming ? (
          <button
            type="button"
            className="trigger-btn stream-btn"
            onClick={onStartStream}
            disabled={isLoading}
          >
            Start Realtime Stream
          </button>
        ) : (
          <button
            type="button"
            className="trigger-btn stop-btn"
            onClick={onStopStream}
          >
            Stop Stream
          </button>
        )}
      </div>
    </section>
  );
}
