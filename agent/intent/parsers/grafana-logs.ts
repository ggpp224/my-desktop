/* AI 生成 By Peng.Guo */
import type { ToolCall } from '../../ollama-client.js';

/**
 * 解析「查日志」/「查日志 …」→ 打开查日志页签。
 */
export function parseQueryGrafanaLogsIntent(userMessage: string): ToolCall | null {
  const text = (userMessage ?? '').trim();
  if (!/^查日志(?:\s+[\s\S]*)?$/.test(text)) return null;
  return {
    name: 'open_grafana_logs_panel',
    arguments: {},
  };
}
