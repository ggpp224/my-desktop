/* AI 生成 By Peng.Guo */
/**
 * 对集成测试仓根目录下指定 .env 文件做多 key upsert。
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

function formatEnvLine(key: string, value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return `${key}=`;
  if (/[\s#"'\\]/.test(trimmed)) {
    return `${key}="${trimmed.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
  }
  return `${key}=${trimmed}`;
}

/** 更新或追加单个变量行；文件不存在时返回 false */
export function upsertEnvFileVars(filePath: string, vars: Record<string, string>): { ok: true } | { ok: false; error: string } {
  if (!existsSync(filePath)) {
    return { ok: false, error: `env 文件不存在：${filePath}` };
  }
  let content = readFileSync(filePath, 'utf8');
  for (const [key, value] of Object.entries(vars)) {
    const line = formatEnvLine(key, value);
    const re = new RegExp(`^${key}=.*(?:\\r?\\n|$)`, 'm');
    content = re.test(content) ? content.replace(re, `${line}\n`) : `${content.trimEnd()}\n${line}\n`;
  }
  writeFileSync(filePath, content.startsWith('\n') ? content.slice(1) : content, 'utf8');
  return { ok: true };
}

export function readEnvFileVars(filePath: string, keys: string[]): Record<string, string> {
  const out: Record<string, string> = {};
  if (!existsSync(filePath)) return out;
  let content = '';
  try {
    content = readFileSync(filePath, 'utf8');
  } catch {
    return out;
  }
  for (const key of keys) {
    const re = new RegExp(`^${key}=(.*)(?:\\r?\\n|$)`, 'm');
    const m = content.match(re);
    if (!m) continue;
    let v = m[1].trim();
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) {
      v = v.slice(1, -1).replace(/\\"/g, '"').replace(/\\\\/g, '\\');
    }
    out[key] = v;
  }
  return out;
}

/** env id → 文件名：'' → .env，'inte' → .env.inte */
export function integrationTestEnvFileName(envId: string): string {
  return envId ? `.env.${envId}` : '.env';
}

export function integrationTestEnvFilePath(projectPath: string, envId: string): string {
  return path.join(projectPath, integrationTestEnvFileName(envId));
}
