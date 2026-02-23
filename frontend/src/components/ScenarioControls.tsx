import { useMemo, useRef, useState, type JSX } from 'react';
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
  onStartStream: (overrideConfig?: MockScenarioConfig) => void;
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

type ParseState = 'valid' | 'invalid' | 'neutral';
type InputKind = 'slash' | 'nl';
type SlashCommandId = 'scenario' | 'mode' | 'target' | 'decision' | 'run' | 'help';

interface InputParseResult {
  nextConfig: MockScenarioConfig;
  kind: InputKind;
  state: ParseState;
  canExecute: boolean;
  message: string;
  parameterHint?: string;
}

interface SlashCommandDefinition {
  id: SlashCommandId;
  usage: string;
  description: string;
  template: string;
  hint: string;
}

const slashCommands: SlashCommandDefinition[] = [
  {
    id: 'scenario',
    usage: '/scenario <SCENARIO_ID>',
    description: '指定执行场景',
    template: '/scenario ',
    hint: '参数示例：ACUTE_0DAY_BLOCK'
  },
  {
    id: 'mode',
    usage: '/mode <POSITIVE|NEGATIVE>',
    description: '指定样本模式',
    template: '/mode ',
    hint: '参数示例：NEGATIVE'
  },
  {
    id: 'target',
    usage: '/target <asset>',
    description: '指定目标资产',
    template: '/target ',
    hint: '参数示例：corp-app-gateway-01'
  },
  {
    id: 'decision',
    usage: '/decision <APPROVE|REJECT|AUTO>',
    description: '指定审批预设',
    template: '/decision ',
    hint: '参数示例：APPROVE'
  },
  {
    id: 'run',
    usage: '/run <SCENARIO_ID> <MODE> <TARGET> [DECISION]',
    description: '一条命令设置全部参数',
    template: '/run ',
    hint: '参数示例：ACUTE_0DAY_BLOCK NEGATIVE corp-app-gateway-01 APPROVE'
  },
  {
    id: 'help',
    usage: '/help',
    description: '查看命令帮助',
    template: '/help',
    hint: '展示当前支持的命令'
  }
];

const scenarioKeywordRules: Array<{ scenarioId: ScenarioId; keywords: string[] }> = [
  { scenarioId: 'ACUTE_0DAY_BLOCK', keywords: ['0day', '高危', '阻断', '紧急'] },
  { scenarioId: 'ACUTE_0DAY_PENDING_APPROVAL', keywords: ['待审批', '人工', '确认后执行'] },
  { scenarioId: 'ACUTE_0DAY_CVE_INTAKE', keywords: ['情报', '摄取', 'cve', '收敛线索'] },
  { scenarioId: 'SYSTEM_VULN_CHECK', keywords: ['漏洞', '研判', '可利用性', '巡检'] }
];

const modeKeywordRules: Array<{ mode: ScenarioMode; keywords: string[] }> = [
  { mode: 'NEGATIVE', keywords: ['负向', '攻击', '对抗', '异常'] },
  { mode: 'POSITIVE', keywords: ['正向', '基线', '验证', '正常'] }
];

const decisionKeywordRules: Array<{ decision: ApprovalDecision | undefined; keywords: string[] }> = [
  { decision: 'APPROVE', keywords: ['批准', '同意', '通过'] },
  { decision: 'REJECT', keywords: ['驳回', '拒绝', '否决'] },
  { decision: undefined, keywords: ['自动', '默认'] }
];

function parseNaturalLanguage(input: string, current: MockScenarioConfig): InputParseResult {
  const text = input.toLowerCase();
  const nextConfig: MockScenarioConfig = { ...current };
  const matchedParts: string[] = [];

  for (const rule of scenarioKeywordRules) {
    if (rule.keywords.some((keyword) => text.includes(keyword))) {
      nextConfig.scenarioId = rule.scenarioId;
      matchedParts.push(`场景→${rule.scenarioId}`);
      break;
    }
  }

  for (const rule of modeKeywordRules) {
    if (rule.keywords.some((keyword) => text.includes(keyword))) {
      nextConfig.mode = rule.mode;
      matchedParts.push(`模式→${rule.mode}`);
      break;
    }
  }

  for (const rule of decisionKeywordRules) {
    if (rule.keywords.some((keyword) => text.includes(keyword))) {
      nextConfig.decision = rule.decision;
      matchedParts.push(`审批→${rule.decision ?? 'AUTO'}`);
      break;
    }
  }

  const assetMatch = input.match(/(?:资产|target|目标)[:：\s]+([^，。\n]+)/i);
  if (assetMatch?.[1]) {
    nextConfig.targetAsset = assetMatch[1].trim();
    matchedParts.push(`目标→${nextConfig.targetAsset}`);
  }

  if (matchedParts.length > 0) {
    return {
      nextConfig,
      kind: 'nl',
      state: 'valid',
      canExecute: true,
      message: `自然语言解析：${matchedParts.join(' ｜ ')}`
    };
  }

  return {
    nextConfig,
    kind: 'nl',
    state: 'neutral',
    canExecute: true,
    message: '自然语言未命中关键词，将沿用当前配置。'
  };
}

function parseSlashInput(input: string, current: MockScenarioConfig): InputParseResult {
  const trimmed = input.trim();
  const segments = trimmed.split(/\s+/).filter((item) => item.length > 0);

  if (segments.length === 0 || segments[0] === '/') {
    return {
      nextConfig: current,
      kind: 'slash',
      state: 'neutral',
      canExecute: false,
      message: '请输入命令名称，例如 /scenario。',
      parameterHint: '输入 / 后可选择命令模板。'
    };
  }

  const commandToken = segments[0].replace(/^\//, '').toLowerCase();
  const definition = slashCommands.find((item) => item.id === commandToken);
  if (!definition) {
    return {
      nextConfig: current,
      kind: 'slash',
      state: 'invalid',
      canExecute: false,
      message: `未知命令：/${commandToken}`,
      parameterHint: '可用命令：/scenario /mode /target /decision /run /help'
    };
  }

  const nextConfig: MockScenarioConfig = { ...current };

  if (definition.id === 'help') {
    return {
      nextConfig,
      kind: 'slash',
      state: 'neutral',
      canExecute: false,
      message: slashCommands.map((item) => item.usage).join('  ｜  '),
      parameterHint: definition.hint
    };
  }

  if (definition.id === 'scenario') {
    const scenarioId = segments[1] as ScenarioId | undefined;
    if (!scenarioId) {
      return {
        nextConfig,
        kind: 'slash',
        state: 'invalid',
        canExecute: false,
        message: '缺少场景参数。',
        parameterHint: definition.hint
      };
    }

    if (!scenarioOptions.some((option) => option.id === scenarioId)) {
      return {
        nextConfig,
        kind: 'slash',
        state: 'invalid',
        canExecute: false,
        message: `未知场景：${scenarioId}`,
        parameterHint: definition.hint
      };
    }

    nextConfig.scenarioId = scenarioId;
  }

  if (definition.id === 'mode') {
    const mode = segments[1]?.toUpperCase() as ScenarioMode | undefined;
    if (!mode) {
      return {
        nextConfig,
        kind: 'slash',
        state: 'invalid',
        canExecute: false,
        message: '缺少模式参数。',
        parameterHint: definition.hint
      };
    }

    if (!modeOptions.some((option) => option.id === mode)) {
      return {
        nextConfig,
        kind: 'slash',
        state: 'invalid',
        canExecute: false,
        message: `未知模式：${mode}`,
        parameterHint: definition.hint
      };
    }

    nextConfig.mode = mode;
  }

  if (definition.id === 'target') {
    const target = segments.slice(1).join(' ').trim();
    if (target.length === 0) {
      return {
        nextConfig,
        kind: 'slash',
        state: 'invalid',
        canExecute: false,
        message: '缺少目标资产参数。',
        parameterHint: definition.hint
      };
    }

    nextConfig.targetAsset = target;
  }

  if (definition.id === 'decision') {
    const decision = segments[1]?.toUpperCase();
    if (!decision) {
      return {
        nextConfig,
        kind: 'slash',
        state: 'invalid',
        canExecute: false,
        message: '缺少审批参数。',
        parameterHint: definition.hint
      };
    }

    if (decision === 'AUTO' || decision === 'DEFAULT') {
      delete nextConfig.decision;
    } else if (decision === 'APPROVE' || decision === 'REJECT') {
      nextConfig.decision = decision as ApprovalDecision;
    } else {
      return {
        nextConfig,
        kind: 'slash',
        state: 'invalid',
        canExecute: false,
        message: `未知审批动作：${decision}`,
        parameterHint: definition.hint
      };
    }
  }

  if (definition.id === 'run') {
    const scenarioId = segments[1] as ScenarioId | undefined;
    const mode = segments[2]?.toUpperCase() as ScenarioMode | undefined;
    const target = segments[3];
    const decision = segments[4]?.toUpperCase();

    if (!scenarioId || !mode || !target) {
      return {
        nextConfig,
        kind: 'slash',
        state: 'invalid',
        canExecute: false,
        message: '缺少 run 必填参数。',
        parameterHint: definition.hint
      };
    }

    if (!scenarioOptions.some((option) => option.id === scenarioId)) {
      return {
        nextConfig,
        kind: 'slash',
        state: 'invalid',
        canExecute: false,
        message: `未知场景：${scenarioId}`,
        parameterHint: definition.hint
      };
    }

    if (!modeOptions.some((option) => option.id === mode)) {
      return {
        nextConfig,
        kind: 'slash',
        state: 'invalid',
        canExecute: false,
        message: `未知模式：${mode}`,
        parameterHint: definition.hint
      };
    }

    nextConfig.scenarioId = scenarioId;
    nextConfig.mode = mode;
    nextConfig.targetAsset = target;

    if (decision === 'APPROVE' || decision === 'REJECT') {
      nextConfig.decision = decision as ApprovalDecision;
    } else if (decision === 'AUTO' || decision === 'DEFAULT' || decision === undefined) {
      delete nextConfig.decision;
    } else {
      return {
        nextConfig,
        kind: 'slash',
        state: 'invalid',
        canExecute: false,
        message: `未知审批动作：${decision}`,
        parameterHint: definition.hint
      };
    }
  }

  return {
    nextConfig,
    kind: 'slash',
    state: 'valid',
    canExecute: true,
    message: `命令已识别：${definition.usage}`,
    parameterHint: definition.hint
  };
}

function parseUnifiedInput(input: string, current: MockScenarioConfig): InputParseResult {
  const trimmed = input.trim();
  if (trimmed.length === 0) {
    return {
      nextConfig: current,
      kind: 'nl',
      state: 'neutral',
      canExecute: false,
      message: '请输入自然语言，或输入 / 调出命令。'
    };
  }

  if (trimmed.startsWith('/')) {
    return parseSlashInput(trimmed, current);
  }

  return parseNaturalLanguage(trimmed, current);
}

function getSlashSuggestions(input: string): SlashCommandDefinition[] {
  const trimmed = input.trim();
  if (!trimmed.startsWith('/')) {
    return [];
  }

  const token = trimmed.slice(1).split(/\s+/)[0]?.toLowerCase() ?? '';
  if (token.length === 0) {
    return slashCommands;
  }

  return slashCommands.filter((command) => command.id.startsWith(token));
}

export function ScenarioControls({
  config,
  isLoading,
  isStreaming,
  onChange,
  onStartStream,
  onStopStream
}: ScenarioControlsProps): JSX.Element {
  const [inputValue, setInputValue] = useState<string>('');
  const [hasTouched, setHasTouched] = useState<boolean>(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const parseResult = useMemo(() => parseUnifiedInput(inputValue, config), [inputValue, config]);
  const suggestions = useMemo(() => getSlashSuggestions(inputValue), [inputValue]);

  const scenarioLabelMap = useMemo(() => {
    return new Map(scenarioOptions.map((option) => [option.id, option.label]));
  }, []);

  const modeLabelMap = useMemo(() => {
    return new Map(modeOptions.map((option) => [option.id, option.label]));
  }, []);

  const previewSummary = useMemo(() => {
    const previewConfig = parseResult.nextConfig;
    const scenarioLabel = scenarioLabelMap.get(previewConfig.scenarioId) ?? previewConfig.scenarioId;
    const modeLabel = modeLabelMap.get(previewConfig.mode) ?? previewConfig.mode;
    const decisionLabel = previewConfig.decision ?? 'AUTO';

    return `场景：${scenarioLabel} ｜ 模式：${modeLabel} ｜ 目标：${previewConfig.targetAsset} ｜ 审批：${decisionLabel}`;
  }, [modeLabelMap, parseResult.nextConfig, scenarioLabelMap]);

  const executeInput = (): void => {
    if (isLoading || isStreaming || !parseResult.canExecute) {
      return;
    }

    onChange(parseResult.nextConfig);
    onStartStream(parseResult.nextConfig);
  };

  const applySuggestion = (command: SlashCommandDefinition): void => {
    setInputValue(command.template);
    setHasTouched(true);
    requestAnimationFrame(() => {
      inputRef.current?.focus();
    });
  };

  const feedbackClass = parseResult.state === 'valid' ? 'valid' : parseResult.state === 'invalid' ? 'invalid' : 'idle';
  const showSlashHelper = inputValue.trim().startsWith('/');

  return (
    <section className="panel control-panel single-control-panel">
      <h2 className="panel-title">ENTERPRISE SCENARIO CONTROL</h2>

      <div className="control-preview-strip">
        <span className="label">执行预览</span>
        <p>{previewSummary}</p>
        <small className={`command-feedback ${feedbackClass}`}>{parseResult.message}</small>
      </div>

      {isStreaming && <p className="control-mode-note locked">流运行中，参数已锁定；停止后可编辑。</p>}

      <div className="single-input-shell">
        <input
          ref={inputRef}
          type="text"
          className={`unified-command-input${hasTouched && parseResult.state === 'invalid' ? ' input-error' : ''}`}
          placeholder="输入自然语言，或输入 / 调出命令…"
          value={inputValue}
          onChange={(event) => {
            setInputValue(event.target.value);
            setHasTouched(true);
          }}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault();
              executeInput();
            }
          }}
          disabled={isLoading || isStreaming}
          aria-label="统一策略输入框"
        />

        {showSlashHelper ? (
          <div className="slash-helper-panel">
            {suggestions.length === 0 ? (
              <p className="slash-empty">未匹配到命令，可输入 /help 查看命令列表。</p>
            ) : (
              <div className="slash-command-list">
                {suggestions.map((command) => (
                  <button
                    key={command.id}
                    type="button"
                    className="slash-command-item"
                    onClick={() => applySuggestion(command)}
                    disabled={isLoading || isStreaming}
                  >
                    <code>{command.usage}</code>
                    <span className="slash-command-desc">{command.description}</span>
                  </button>
                ))}
              </div>
            )}
            <small className="command-hint">参数提示：{parseResult.parameterHint ?? '选择命令后查看参数格式'}</small>
          </div>
        ) : (
          <small className="chat-hint">自然语言会直接解析成执行配置；输入 / 可使用结构化命令。</small>
        )}
      </div>

      <div className="action-buttons">
        {!isStreaming ? (
          <button
            type="button"
            className="btn-primary icon-btn stream-btn"
            onClick={executeInput}
            disabled={isLoading || !parseResult.canExecute}
            title={parseResult.canExecute ? '按当前解析结果启动实时流' : parseResult.message}
            aria-label="Start Realtime Stream"
          >
            <span aria-hidden="true">▶</span>
          </button>
        ) : (
          <button
            type="button"
            className="btn-primary icon-btn stop"
            onClick={onStopStream}
            aria-label="停止实时流"
            title="停止实时流"
          >
            <span aria-hidden="true">■</span>
          </button>
        )}
      </div>
    </section>
  );
}
