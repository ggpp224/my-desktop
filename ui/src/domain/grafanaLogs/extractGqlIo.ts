/* AI 生成 By Peng.Guo */
import { parse, print } from 'graphql';

export type LogLineLike = {
  timeText?: string;
  line?: string;
  service?: string;
};

export type GqlIoExtract = {
  operation: string;
  input: string;
  /** 请求 headers（已从 body 拆出，便于单独展示） */
  requestHeaders?: string;
  output: string;
  requestLine?: string;
  responseLine?: string;
  /** 出参是否因日志截断无法完整还原 */
  outputTruncated?: boolean;
  responseMeta?: {
    uri?: string;
    status?: string;
    costMs?: string;
    bodyNote?: string;
  };
};

/**
 * 用官方 graphql-js 的 parse + print 格式化（GraphQL 社区标准做法之一）。
 * 解析失败时回退原文，避免非标准片段把查日志打挂。
 * @see https://graphql.org/graphql-js/language/#print
 * @see https://github.com/graphql/graphql.github.io/issues/1801（社区也常用 Prettier parser:graphql）
 */
export function formatGraphqlQuery(src: string): string {
  const s = src.trim();
  if (!s) return '';
  try {
    return print(parse(s));
  } catch {
    return s;
  }
}

function prettyGraphqlRequestJson(obj: Record<string, unknown>): string {
  const query = typeof obj.query === 'string' ? formatGraphqlQuery(obj.query) : '';
  const rest: Record<string, unknown> = { ...obj };
  delete rest.query;
  // 避免 JSON.stringify 把 query 换行逃成 \n，入参区直接展示可读 GQL
  const restKeys = Object.keys(rest).filter((k) => {
    const v = rest[k];
    if (v == null || v === '') return false;
    if (typeof v === 'object' && !Array.isArray(v) && Object.keys(v as object).length === 0) return false;
    return true;
  });
  if (!query) return JSON.stringify(obj, null, 2);
  if (restKeys.length === 0) return query;
  const restObj: Record<string, unknown> = {};
  for (const k of restKeys) restObj[k] = rest[k];
  return `${query}\n---\n${JSON.stringify(restObj, null, 2)}\n`;
}

/** 从可能粘了 `]| |[headers:…]` 的文本里抠出第一个完整 JSON 对象 */
function extractBalancedJsonObject(raw: string): string | undefined {
  const start = raw.indexOf('{');
  if (start < 0) return undefined;
  let depth = 0;
  let inStr = false;
  let esc = false;
  for (let i = start; i < raw.length; i++) {
    const ch = raw[i]!;
    if (inStr) {
      if (esc) {
        esc = false;
        continue;
      }
      if (ch === '\\') {
        esc = true;
        continue;
      }
      if (ch === '"') inStr = false;
      continue;
    }
    if (ch === '"') {
      inStr = true;
      continue;
    }
    if (ch === '{') depth++;
    else if (ch === '}') {
      depth--;
      if (depth === 0) return raw.slice(start, i + 1);
    }
  }
  return undefined;
}

function prettyJsonOrRaw(raw: string): string {
  const t = raw.trim();
  if (!t) return '';
  const candidates = [t];
  const balanced = extractBalancedJsonObject(t);
  if (balanced && balanced !== t) candidates.unshift(balanced);

  for (const candidate of candidates) {
    try {
      const parsed = JSON.parse(candidate) as unknown;
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        const obj = parsed as Record<string, unknown>;
        if (typeof obj.query === 'string') return prettyGraphqlRequestJson(obj);
      }
      return JSON.stringify(parsed, null, 2);
    } catch {
      // try next candidate
    }
  }

  // 截断 JSON：尽量原样展示；若像裸 GQL 再尝试 format
  if (/[{(]/.test(t) && /[A-Za-z_][A-Za-z0-9_]*\s*[({\s]/.test(t)) {
    return formatGraphqlQuery(t);
  }
  return t;
}

/** 从不完整 JSON 里尽量抠出 data / errors 片段 */
function salvageGraphqlPayload(raw: string): string {
  const t = raw.trim();
  if (!t) return '';
  const pretty = prettyJsonOrRaw(t);
  if (pretty !== t || (t.startsWith('{') && t.includes('"data"'))) {
    // pretty 成功，或本身像 GraphQL 响应
    try {
      JSON.parse(t);
      return pretty;
    } catch {
      // fall through salvage
    }
  }

  const dataMatch = t.match(/"data"\s*:\s*(\{[\s\S]*|\[[\s\S]*)/);
  const errorsMatch = t.match(/"errors"\s*:\s*(\[[\s\S]*)/);
  if (!dataMatch && !errorsMatch) return prettyJsonOrRaw(t);

  const parts: string[] = [];
  if (dataMatch?.[1]) parts.push(`"data": ${trimTrailingJunk(dataMatch[1])}`);
  if (errorsMatch?.[1]) parts.push(`"errors": ${trimTrailingJunk(errorsMatch[1])}`);
  return `{\n  ${parts.join(',\n  ')}\n}\n/* partial: 日志截断，已尽量保留片段 */`;
}

function trimTrailingJunk(s: string): string {
  return s.replace(/\]\|\s*$/, '').replace(/\]\s*$/, '').trim();
}

function extractSpanId(line: string): string | undefined {
  // [webx…hos8:0a4db8b19mlxhx3uqho-R14q] 或仅 R14q
  const m =
    line.match(/:([0-9A-Za-z_-]*R\d+[a-z]?)\]/) ||
    line.match(/\[([0-9A-Za-z_-]*R\d+[a-z]?)\]/);
  return m?.[1];
}

function extractHttpRequestBody(line: string): string {
  // SecurityAndLoggingFilter - http request - ... |[body: {...}]| 后常再跟 |[headers: …]
  const marker = line.match(/\|?\[body:\s*/i);
  if (!marker || marker.index == null) return '';
  const fromBody = line.slice(marker.index + marker[0].length);
  const json =
    extractBalancedJsonObject(fromBody) ||
    fromBody.replace(/\]\|\s*[\s\S]*$/, '').replace(/\]\|\s*$/, '').replace(/\]\s*$/, '').trim();
  if (!json) return '';
  return prettyJsonOrRaw(json);
}

/**
 * 解析 `| [headers: {k=v, accept=a, b, c, …}]`
 * value 里可能含逗号，按「下一个 key=」切分。
 */
export function formatRequestHeaders(rawInner: string): string {
  const inner = rawInner.trim().replace(/^\{/, '').replace(/\}$/, '').trim();
  if (!inner) return '';
  const obj: Record<string, string> = {};
  for (const part of inner.split(/,\s*(?=[A-Za-z0-9_-]+=)/)) {
    const eq = part.indexOf('=');
    if (eq <= 0) continue;
    const key = part.slice(0, eq).trim();
    const value = part.slice(eq + 1).trim();
    if (key) obj[key] = value;
  }
  if (Object.keys(obj).length === 0) return inner;
  return JSON.stringify(obj, null, 2);
}

function extractHttpRequestHeaders(line: string): string {
  const m = line.match(/\|?\[headers:\s*(\{[\s\S]*)\]\s*\|?\s*$/i) || line.match(/\|?\[headers:\s*(\{[\s\S]*)$/i);
  if (!m?.[1]) return '';
  const balanced = extractBalancedJsonObject(m[1]);
  // 日志里是 {k=v} 而非 JSON，balanced 按花括号切出整段即可
  const raw = (balanced || m[1].replace(/\]\|\s*$/, '').replace(/\]\s*$/, '')).trim();
  return formatRequestHeaders(raw);
}

function extractHttpResponseParts(line: string): {
  uri?: string;
  status?: string;
  costMs?: string;
  body: string;
  truncated: boolean;
  bodyNote?: string;
} {
  const uri = line.match(/\[URI:\s*([^\]]+)\]/i)?.[1]?.trim();
  const status = line.match(/\[status:\s*([^\]]+)\]/i)?.[1]?.trim();
  const costMs = line.match(/\[cost:\s*([^\]]+)\]/i)?.[1]?.trim();

  // [body #3758+: ] 或 [body #4096+: {...truncated]
  const trunc = line.match(/\[body #(\d+)\+:\s*([\s\S]*?)\]\s*$/i);
  if (trunc) {
    const size = trunc[1] ?? '';
    const partial = (trunc[2] ?? '').trim();
    if (!partial) {
      return {
        uri,
        status,
        costMs,
        body: '',
        truncated: true,
        bodyNote: `日志截断：body #${size}+ 未写入内容`,
      };
    }
    return {
      uri,
      status,
      costMs,
      body: salvageGraphqlPayload(partial),
      truncated: true,
      bodyNote: `日志截断：仅保留 body 前缀 #${size}+，已尽量解析`,
    };
  }

  const full = line.match(/\[body:\s*([\s\S]*?)\]\s*$/i);
  if (full?.[1]) {
    return { uri, status, costMs, body: prettyJsonOrRaw(full[1].trim()), truncated: false };
  }

  return { uri, status, costMs, body: '', truncated: false };
}

/** 从任意日志行抠 GraphQL 响应 JSON（data/errors） */
function extractGraphqlResponseFromAnyLine(line: string): string {
  // gql executed ... data={...} / result={"data":...}
  const named = line.match(/\b(?:data|result|response)\s*[:=]\s*(\{[\s\S]*)/i);
  if (named?.[1]) {
    const body = named[1].replace(/\]\|\s*$/, '').replace(/\]\s*$/, '').trim();
    if (/"data"\s*:|"errors"\s*:/.test(body)) {
      return salvageGraphqlPayload(body);
    }
  }

  // 行内直接出现 {"data":...} / {"errors":...}
  const idxData = line.search(/\{\s*"data"\s*:/);
  const idxErr = line.search(/\{\s*"errors"\s*:/);
  const start = [idxData, idxErr].filter((i) => i >= 0).sort((a, b) => a - b)[0];
  if (start == null || start < 0) return '';
  return salvageGraphqlPayload(line.slice(start));
}

function extractOperationFromInput(input: string, fallbackLine = ''): string {
  try {
    const obj = JSON.parse(input) as { operationName?: string; query?: string };
    if (obj.operationName) return String(obj.operationName);
    if (typeof obj.query === 'string') {
      const m = obj.query.match(/\b([A-Z][A-Za-z0-9_]*)\s*\(/);
      if (m?.[1]) return m[1];
    }
  } catch {
    // ignore
  }
  const fromQuery = fallbackLine.match(/"query"\s*:\s*"\{\\n\s*([A-Z][A-Za-z0-9_]*)/);
  if (fromQuery?.[1]) return fromQuery[1];
  const fromPlain = fallbackLine.match(/\b([A-Z][A-Za-z0-9_]*)\s*\(/);
  if (fromPlain?.[1] && !['POST', 'GET', 'INFO'].includes(fromPlain[1])) return fromPlain[1];
  return '';
}

function isGraphqlUri(uri?: string): boolean {
  return !!uri && /graphql/i.test(uri);
}

type ReqItem = { span?: string; line: string; body: string; headers: string; time: number };
type ResItem = {
  span?: string;
  line: string;
  body: string;
  truncated: boolean;
  meta: { uri?: string; status?: string; costMs?: string; bodyNote?: string };
  time: number;
};

/** 从日志行提取最终 GQL 入参/出参（适配 SecurityAndLoggingFilter，并尽量兜底其它行） */
export function extractGqlIo(lines: LogLineLike[]): GqlIoExtract {
  const reqs: ReqItem[] = [];
  const ress: ResItem[] = [];
  const fallbackOutputs: { time: number; body: string; line: string }[] = [];

  for (const row of lines) {
    const line = row.line ?? '';
    const time = Date.parse(row.timeText || '') || 0;
    const span = extractSpanId(line);

    if (/http request/i.test(line)) {
      const body = extractHttpRequestBody(line);
      const headers = extractHttpRequestHeaders(line);
      reqs.push({ span, line, body, headers, time });
      continue;
    }
    if (/http response/i.test(line)) {
      const parts = extractHttpResponseParts(line);
      ress.push({
        span,
        line,
        body: parts.body,
        truncated: parts.truncated,
        meta: {
          uri: parts.uri,
          status: parts.status,
          costMs: parts.costMs,
          bodyNote: parts.bodyNote,
        },
        time,
      });
      continue;
    }

    const alt = extractGraphqlResponseFromAnyLine(line);
    // 仅接受真正的 GraphQL 响应片段，避免把 request query 当作出参
    if (alt && (/"data"\s*:/.test(alt) || /"errors"\s*:/.test(alt))) {
      fallbackOutputs.push({ time, body: alt, line });
    }
  }

  // 优先带 GraphQL query 的 request
  const gqlReqs = reqs.filter((r) => /"query"\s*:/.test(r.body) || /graphql/i.test(r.line));
  const preferredReq = [...gqlReqs].sort((a, b) => b.time - a.time)[0] ?? [...reqs].sort((a, b) => b.time - a.time)[0];

  let matchedRes: ResItem | undefined;
  if (preferredReq?.span) {
    const sameSpan = ress.filter((r) => r.span === preferredReq.span);
    matchedRes =
      sameSpan.find((r) => isGraphqlUri(r.meta.uri)) ||
      [...sameSpan].sort((a, b) => b.time - a.time)[0];
  }
  if (!matchedRes) {
    matchedRes =
      [...ress].filter((r) => isGraphqlUri(r.meta.uri)).sort((a, b) => b.time - a.time)[0] ||
      [...ress].sort((a, b) => b.time - a.time)[0];
  }

  const input = preferredReq?.body || '';
  const operation = extractOperationFromInput(input, preferredReq?.line || '');

  let output = matchedRes?.body || '';
  let outputTruncated = !!matchedRes?.truncated;
  const fallback = [...fallbackOutputs].sort((a, b) => b.time - a.time)[0];

  // Filter 出参空/截断时：从其它行尽量补
  if ((!output || (matchedRes?.truncated && !matchedRes.body)) && fallback?.body) {
    output = fallback.body;
    outputTruncated = true;
  } else if (matchedRes?.truncated && output) {
    // 已有截断前缀：直接展示能拿到的内容，不额外包一层 meta
    outputTruncated = true;
  } else if (matchedRes?.truncated && !output) {
    output = JSON.stringify(
      {
        status: matchedRes.meta.status ?? null,
        cost: matchedRes.meta.costMs ?? null,
        uri: matchedRes.meta.uri ?? null,
        truncated: true,
        message: matchedRes.meta.bodyNote || '日志中 response body 被截断',
      },
      null,
      2
    );
  } else if (!output && fallback?.body) {
    output = fallback.body;
  }

  return {
    operation,
    input,
    requestHeaders: preferredReq?.headers || undefined,
    output,
    requestLine: preferredReq?.line,
    responseLine: matchedRes?.line || fallback?.line,
    outputTruncated: outputTruncated || undefined,
    responseMeta: matchedRes?.meta,
  };
}
