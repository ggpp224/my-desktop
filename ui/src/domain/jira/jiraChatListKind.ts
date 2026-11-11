/* AI 生成 By Peng.Guo */

/** 聊天区 Jira 表格形态。经办人任务带关闭操作，其余只读或自有操作。 */
export type JiraChatListKind = 'todo' | 'inProgress' | 'assigneeTasks' | 'readonly';

const KIND_BY_TOOL: Record<string, JiraChatListKind> = {
  search_todo_bugs: 'todo',
  search_in_progress_bugs: 'inProgress',
  search_assignee_tasks: 'assigneeTasks',
  search_my_tasks: 'readonly',
  search_assignee_bugs: 'readonly',
  search_weekly_done_tasks: 'readonly',
  search_weekly_handoff_bugs: 'readonly',
};

export function resolveJiraChatListKind(tool: string | undefined): JiraChatListKind | null {
  if (!tool) return null;
  return KIND_BY_TOOL[tool] ?? null;
}

/** 经办人任务列表在操作列提供「关闭」。 */
export function jiraChatListOffersClose(kind: JiraChatListKind | null): boolean {
  return kind === 'assigneeTasks';
}
