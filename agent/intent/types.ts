/* AI 生成 By Peng.Guo */
import type { ProjectCapabilityInput } from '../../config/command-hints.js';
import type { ToolCall } from '../ollama-client.js';

export type IntentChannel = 'chat' | 'cli';

export type IntentSource =
  | 'fixed-exact'
  | 'pattern-deploy'
  | 'pattern-merge'
  | 'pattern-start'
  | 'pattern-workflow'
  | 'pattern-composite'
  | 'pattern-weekly-task'
  | 'pattern-grafana-logs'
  | 'knowledge-qa'
  | 'command-unresolved'
  | 'llm-full'
  | 'llm-scoped'
  | 'llm-no-terminal';

export type LlmPolicy = 'full' | 'scoped' | 'no-terminal';

export type ResolvedIntent =
  | {
      kind: 'direct';
      source: IntentSource;
      toolCall: ToolCall;
      tool: string;
      skipLlm: true;
    }
  | {
      kind: 'knowledge';
      source: 'knowledge-qa';
      toolCall: ToolCall;
      tool: 'query_knowledge_base';
      skipLlm: true;
    }
  | {
      kind: 'unresolved';
      source: 'command-unresolved';
      spoken: string;
      message: string;
      skipLlm: true;
    }
  | {
      kind: 'llm';
      source: IntentSource;
      llmPolicy: LlmPolicy;
      allowedTools?: readonly string[];
      skipLlm: false;
    };

export type IntentResolveContext = {
  userMessage: string;
  normalizedMessage: string;
  explicitProjectCode: string | null;
};

export type ResolveIntentOptions = {
  projects: ProjectCapabilityInput[];
  /** chat：必须 / 才走命令；cli：裸口令即可（可选 /） */
  channel?: IntentChannel;
};
