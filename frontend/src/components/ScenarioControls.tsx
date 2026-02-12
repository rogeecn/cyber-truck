import { useMemo, useState, type JSX } from 'react';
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
  onStartStream: () => void;
  onStopStream: () => void;
}

const scenarioOptions: Array<{ id: ScenarioId; label: string }> = [
  { id: 'ACUTE_0DAY_BLOCK', label: '急性 0day 阻断' },
  { id: 'ACUTE_0DAY_PENDING_APPROVAL', label: '0day 待审批阻断' },
  { id: 'ACUTE_0DAY_CVE_INTAKE', label: '0day 情报摄取' },
  { id: 'SYSTEM_VULN_CHECK', label: '系统漏洞可利用性研判' }
];

const modeOptions: Array<{ id: ScenarioMode; label: string }> = [
  { id: 'POSITIVE', label: '正向样本' },
  { id: 'NEGATIVE', label: '负向样本' }
];

const decisionOptions: Array<{ id: ApprovalDecision | ''; label: string }> = [
  { id: '', label: '自动判定' },
  { id: 'APPROVE', label: '人工批准' },
  { id: 'REJECT', label: '人工驳回' }
];

type InputMode = 'CHAT' | 'COMMAND';

function parseCommandInput(input: string, current: MockScenarioConfig): MockScenarioConfig {
  const trimmed = input.trim();
  if (!trimmed.startsWith('/')) {
    return current;
  }

  const segments = trimmed.split(/\s+/).filter((item) => item.length > 0);
  if (segments.length === 0) {
    return current;
  }

  const command = segments[0].replace(/^\//, '').toLowerCase();
  const nextConfig: MockScenarioConfig = { ...current };

  if (command === 'scenario' && segments[1]) {
    const scenarioId = segments[1] as ScenarioId;
    if (scenarioOptions.some((option) => option.id === scenarioId)) {
      nextConfig.scenarioId = scenarioId;
    }
  }

  if (command === 'mode' && segments[1]) {
    const scenarioMode = segments[1].toUpperCase() as ScenarioMode;
    if (modeOptions.some((option) => option.id === scenarioMode)) {
      nextConfig.mode = scenarioMode;
    }
  }

  if (command === 'target' && segments[1]) {
    nextConfig.targetAsset = segments.slice(1).join(' ');
  }

  if (command === 'decision' && segments[1]) {
    const decisionValue = segments[1].toUpperCase() as ApprovalDecision;
    if (decisionValue === 'APPROVE' || decisionValue === 'REJECT') {
      nextConfig.decision = decisionValue;
    } else {
      delete nextConfig.decision;
    }
  }

  return nextConfig;
}

export function ScenarioControls({
  config,
  isLoading,
  isStreaming,
  onChange,
  onStartStream,
  onStopStream
}: ScenarioControlsProps): JSX.Element {
  const [inputMode, setInputMode] = useState<InputMode>('CHAT');
  const [chatInput, setChatInput] = useState<string>('');
  const [commandInput, setCommandInput] = useState<string>('/scenario ACUTE_0DAY_BLOCK');

  const setField = <TField extends keyof MockScenarioConfig>(field: TField, value: MockScenarioConfig[TField]): void => {
    onChange({ ...config, [field]: value });
  };

  const commandHint = useMemo(() => {
    return '可用命令：/scenario <SCENARIO_ID>  /mode <POSITIVE|NEGATIVE>  /target <asset>  /decision <APPROVE|REJECT>';
  }, []);

  const handleChatSubmit: NonNullable<JSX.IntrinsicElements['form']['onSubmit']> = (event) => {
    event.preventDefault();
    if (chatInput.trim().length === 0) {
      return;
    }

    onStartStream();
  };

  const handleCommandExecute = (): void => {
    const nextConfig = parseCommandInput(commandInput, config);
    onChange(nextConfig);
    onStartStream();
  };

  return (
    <section className="panel control-panel">
      <h2 className="panel-title">ENTERPRISE SCENARIO CONTROL</h2>

      <div className="scenario-mode-tabs" role="tablist" aria-label="控制模式">
        <button
          type="button"
          className={`mode-tab ${inputMode === 'CHAT' ? 'active' : ''}`}
          onClick={() => setInputMode('CHAT')}
          role="tab"
          aria-selected={inputMode === 'CHAT'}
        >
          Chatbox
        </button>
        <button
          type="button"
          className={`mode-tab ${inputMode === 'COMMAND' ? 'active' : ''}`}
          onClick={() => setInputMode('COMMAND')}
          role="tab"
          aria-selected={inputMode === 'COMMAND'}
        >
          /command 模式
        </button>
      </div>

      {inputMode === 'CHAT' ? (
        <form onSubmit={handleChatSubmit} className="chat-input-area">
          <textarea
            className="chat-input"
            placeholder="输入策略说明，例如：请对网关资产执行 0day 快速阻断并汇总证据。"
            value={chatInput}
            onChange={(event) => setChatInput(event.target.value)}
            disabled={isLoading || isStreaming}
          />
          <div className="action-buttons">
            {!isStreaming ? (
              <button
                type="submit"
                className="btn-primary stream-btn"
                disabled={isLoading}
              >
                {isLoading ? '启动中...' : 'Start Realtime Stream'}
              </button>
            ) : (
              <button
                type="button"
                className="btn-primary stop"
                onClick={onStopStream}
              >
                停止实时流
              </button>
            )}
          </div>
        </form>
      ) : (
        <div className="command-mode-shell">
          <label className="control-group">
            <span>模板场景</span>
            <select
              value={config.scenarioId}
              onChange={(event) => setField('scenarioId', event.target.value as ScenarioId)}
              disabled={isLoading || isStreaming}
            >
              {scenarioOptions.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>

          <label className="control-group">
            <span>样本模式</span>
            <select
              value={config.mode}
              onChange={(event) => setField('mode', event.target.value as ScenarioMode)}
              disabled={isLoading || isStreaming}
            >
              {modeOptions.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>

          <label className="control-group">
            <span>目标资产</span>
            <input
              type="text"
              value={config.targetAsset}
              onChange={(event) => setField('targetAsset', event.target.value)}
              disabled={isLoading || isStreaming}
            />
          </label>

          <label className="control-group">
            <span>审批预设</span>
            <select
              value={config.decision ?? ''}
              onChange={(event) => {
                const decisionValue = event.target.value as ApprovalDecision | '';
                setField('decision', decisionValue === '' ? undefined : decisionValue);
              }}
              disabled={isLoading || isStreaming}
            >
              {decisionOptions.map((option) => (
                <option key={option.id || 'AUTO'} value={option.id}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>

          <label className="control-group command-input-group">
            <span>/command 输入</span>
            <input
              type="text"
              value={commandInput}
              onChange={(event) => setCommandInput(event.target.value)}
              disabled={isLoading || isStreaming}
            />
            <small className="command-hint">{commandHint}</small>
          </label>

          <div className="action-buttons">
            {!isStreaming ? (
              <button
                type="button"
                className="btn-primary stream-btn"
                onClick={handleCommandExecute}
                disabled={isLoading}
              >
                {isLoading ? '启动中...' : 'Start Realtime Stream'}
              </button>
            ) : (
              <button
                type="button"
                className="btn-primary stop"
                onClick={onStopStream}
              >
                停止实时流
              </button>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
