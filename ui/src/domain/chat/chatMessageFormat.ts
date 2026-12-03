/* AI 生成 By Peng.Guo */

export type ChatMessageRole = 'user' | 'assistant';

export type ChatMessageFormat = 'markdown' | 'plain';

const MARKDOWN_SYNTAX_REG =
  /(^|\n)\s{0,3}(#{1,6}\s|[-*+]\s|\d+\.\s|>\s|```)|\[[^\]]+\]\([^)]+\)|\|.+\||\*\*[^*\n]+\*\*|`[^`\n]+`/m;

export function isLikelyMarkdown(text: string): boolean {
  return MARKDOWN_SYNTAX_REG.test(text);
}

/** 用户输入保持原样展示；助手回复含 Markdown 语法时按预览渲染 */
export function resolveChatMessageFormat(role: ChatMessageRole, content: string): ChatMessageFormat {
  if (role !== 'assistant') return 'plain';
  return isLikelyMarkdown(content) ? 'markdown' : 'plain';
}
