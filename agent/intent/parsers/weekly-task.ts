/* AI 生成 By Peng.Guo */
import type { ToolCall } from '../../ollama-client.js';

/**
 * 解析「周报插入任务」/「周报插入任务 特性名」。
 * 裸口令也路由到工具（由工具提示需带特性名）。
 */
export function parseInsertWeeklyReportTaskIntent(userMessage: string): ToolCall | null {
  const text = (userMessage ?? '').trim();
  const match = text.match(/^周报插入任务(?:\s+(.+))?$/);
  if (!match) return null;
  const featureName = (match[1] ?? '').trim();
  return {
    name: 'insert_weekly_report_task',
    arguments: featureName ? { featureName } : {},
  };
}
