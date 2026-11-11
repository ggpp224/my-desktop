/* AI 生成 By Peng.Guo */
import type { ProjectCapabilityInput } from '../../config/command-hints.js';
import {
  isCloudEnvOpenIntent,
  resolveExactCommand,
  resolveExactToolCall,
} from '../../config/command-catalog.js';
import type { ToolCall } from '../ollama-client.js';
import { normalizeIntentMessage, parseCommandEnvelope } from './normalize.js';
import {
  parseCompositeNovaMergeAndDeployIntent,
  parseDeployIntent,
  parseInsertWeeklyReportTaskIntent,
  parseMergeIntent,
  parseQueryGrafanaLogsIntent,
  parseStartProjectIntent,
  parseUpgradeNovaWorkflowIntent,
} from './parsers/index.js';
import { extractExplicitProjectCode } from './tool-call-normalize.js';
import type {
  IntentChannel,
  IntentResolveContext,
  IntentSource,
  ResolvedIntent,
  ResolveIntentOptions,
} from './types.js';

const UNKNOWN_COMMAND_HINT =
  '请使用 /开始工作、/部署 nova、/启动 react18 等斜杠命令；自然语言请勿加 /。';

function directIntent(toolCall: ToolCall, source: IntentSource): ResolvedIntent {
  return {
    kind: 'direct',
    source,
    toolCall,
    tool: toolCall.name,
    skipLlm: true,
  };
}

function unresolvedIntent(spoken: string): ResolvedIntent {
  const label = spoken.trim() || '(空)';
  return {
    kind: 'unresolved',
    source: 'command-unresolved',
    spoken,
    message: `未识别命令「${label}」。${UNKNOWN_COMMAND_HINT}`,
    skipLlm: true,
  };
}

function resolvePatternToolCall(ctx: IntentResolveContext): { call: ToolCall; source: IntentSource } | null {
  const { normalizedMessage, explicitProjectCode } = ctx;
  const deploy = parseDeployIntent(normalizedMessage, explicitProjectCode);
  if (deploy) return { call: deploy, source: 'pattern-deploy' };

  const composite = parseCompositeNovaMergeAndDeployIntent(normalizedMessage);
  if (composite) return { call: composite, source: 'pattern-composite' };

  const upgrade = parseUpgradeNovaWorkflowIntent(normalizedMessage);
  if (upgrade) return { call: upgrade, source: 'pattern-workflow' };

  const merge = parseMergeIntent(normalizedMessage);
  if (merge) return { call: merge, source: 'pattern-merge' };

  const start = parseStartProjectIntent(normalizedMessage);
  if (start) return { call: start, source: 'pattern-start' };

  const weeklyTask = parseInsertWeeklyReportTaskIntent(normalizedMessage);
  if (weeklyTask) return { call: weeklyTask, source: 'pattern-weekly-task' };

  const grafanaLogs = parseQueryGrafanaLogsIntent(normalizedMessage);
  if (grafanaLogs) return { call: grafanaLogs, source: 'pattern-grafana-logs' };

  return null;
}

export function buildIntentResolveContext(
  userMessage: string,
  _projects: ProjectCapabilityInput[]
): IntentResolveContext {
  const normalizedMessage = normalizeIntentMessage(userMessage);
  return {
    userMessage,
    normalizedMessage,
    explicitProjectCode: extractExplicitProjectCode(normalizedMessage),
  };
}

/** 对已剥 `/` 的 spoken 跑 exact + pattern；未命中返回 null */
function resolveCommandSpoken(
  spoken: string,
  projects: ProjectCapabilityInput[]
): ResolvedIntent | null {
  const ctx = buildIntentResolveContext(spoken, projects);
  const { normalizedMessage } = ctx;

  const exact = resolveExactCommand(normalizedMessage);
  if (exact) {
    const resolved = resolveExactToolCall(normalizedMessage);
    if (resolved) {
      return directIntent(
        { name: resolved.tool, arguments: resolved.arguments },
        'fixed-exact'
      );
    }
  }

  const pattern = resolvePatternToolCall(ctx);
  if (pattern) return directIntent(pattern.call, pattern.source);

  return null;
}

function llmFull(): ResolvedIntent {
  return {
    kind: 'llm',
    source: 'llm-full',
    llmPolicy: 'full',
    skipLlm: false,
  };
}

function llmNoTerminal(): ResolvedIntent {
  return {
    kind: 'llm',
    source: 'llm-no-terminal',
    llmPolicy: 'no-terminal',
    skipLlm: false,
  };
}

export function resolveIntent(
  userMessage: string,
  options: ResolveIntentOptions
): ResolvedIntent {
  const channel: IntentChannel = options.channel ?? 'chat';
  const normalizedRaw = normalizeIntentMessage(userMessage);
  const envelope = parseCommandEnvelope(normalizedRaw);

  if (channel === 'chat') {
    if (!envelope.isCommand) {
      if (isCloudEnvOpenIntent(envelope.spoken)) return llmNoTerminal();
      return llmFull();
    }
    const hit = resolveCommandSpoken(envelope.spoken, options.projects);
    return hit ?? unresolvedIntent(envelope.spoken);
  }

  // cli：命令通道，裸口令或可选 /
  const hit = resolveCommandSpoken(envelope.spoken, options.projects);
  return hit ?? unresolvedIntent(envelope.spoken);
}

/** pattern 层二次解析（调用方仅在命令模式下启用；对 spoken 解析） */
export function resolvePatternFallbackIntent(
  spokenOrMessage: string,
  options: { projects: ProjectCapabilityInput[] }
): ResolvedIntent | null {
  const spoken = parseCommandEnvelope(normalizeIntentMessage(spokenOrMessage)).spoken;
  const ctx = buildIntentResolveContext(spoken, options.projects);
  const pattern = resolvePatternToolCall(ctx);
  if (!pattern) return null;
  return directIntent(pattern.call, pattern.source);
}

export function formatIntentLogLine(intent: ResolvedIntent): string {
  if (intent.kind === 'direct') {
    return `[intent] kind=direct source=${intent.source} tool=${intent.tool} skip_llm=true`;
  }
  if (intent.kind === 'knowledge') {
    return `[intent] kind=knowledge source=knowledge-qa tool=query_knowledge_base skip_llm=true`;
  }
  if (intent.kind === 'unresolved') {
    return `[intent] kind=unresolved source=command-unresolved spoken=${JSON.stringify(intent.spoken)} skip_llm=true`;
  }
  const allowed =
    intent.allowedTools && intent.allowedTools.length > 0
      ? ` allowedTools=${intent.allowedTools.join(',')}`
      : '';
  return `[intent] kind=llm source=${intent.source} policy=${intent.llmPolicy}${allowed}`;
}
