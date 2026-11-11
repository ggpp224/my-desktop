/* AI 生成 By Peng.Guo */
import { normalizeLeadingCommandSlash } from '../../config/command-hints.js';

export { normalizeCommandText } from '../../config/command-catalog.js';

export type CommandEnvelope = {
  /** 是否以 `/` 开头（强命令） */
  isCommand: boolean;
  /** 剥掉一个前导 `/` 后的口令正文 */
  spoken: string;
};

/** 解析 `/` 强命令信封；无 `/` 时 spoken 为原文本（首字符「、」视为 `/`） */
export function parseCommandEnvelope(raw: string): CommandEnvelope {
  const text = normalizeLeadingCommandSlash((raw ?? '').trim());
  if (text.startsWith('/')) {
    return { isCommand: true, spoken: text.slice(1).trimStart() };
  }
  return { isCommand: false, spoken: text };
}

/** 兼容用户粘贴「You: ... / AI: ...」对话转录，提取真实用户问题 */
export function normalizeIntentMessage(userMessage: string): string {
  const raw = (userMessage ?? '').trim();
  if (!raw) return '';
  const youLine = raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .find((l) => /^you\s*:/i.test(l));
  if (!youLine) return raw;
  const extracted = youLine.replace(/^you\s*:\s*/i, '').trim();
  return extracted || raw;
}
