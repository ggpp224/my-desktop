/* AI 生成 By Peng.Guo */
import { config } from '../config/default.js';
import { GrafanaMcpClient } from '../mcp/grafana-streamable-http-client.js';

export type GrafanaLogQueryInput = {
  /** 原始 LogQL，或以空格分隔的友好查询（namespace= / service= / hours= / limit= / 关键字） */
  query?: string;
  /** 直接指定 LogQL（优先于 query 友好解析） */
  logql?: string;
  namespace?: string;
  service?: string;
  /** 回溯小时数，默认 config；若同时给 start/end 则以绝对时间为准 */
  hours?: number;
  startRfc3339?: string;
  endRfc3339?: string;
  limit?: number;
  /** 覆盖默认 Loki datasource uid / name */
  datasource?: string;
};

export type GrafanaLogsUiDefaults = {
  defaultNamespace: string;
  defaultHours: number;
  defaultLimit: number;
  defaultDatasourceName: string;
  defaultDatasourceUid: string;
  closeReadWindowSeconds: number;
  serviceADefault: string;
  serviceARegexDefault: string;
  serviceBDefault: string;
  serviceBRegexDefault: string;
};

export type GrafanaLogLine = {
  timestamp?: string;
  timeText?: string;
  line: string;
  service?: string;
  namespace?: string;
  pod?: string;
  level?: string;
};

export type GrafanaLogQueryResult = {
  success: boolean;
  error?: string;
  help?: string;
  logql?: string;
  datasourceUid?: string;
  datasourceName?: string;
  start?: string;
  end?: string;
  limit?: number;
  total?: number;
  lines: GrafanaLogLine[];
  hints?: unknown;
};

export type ParsedFriendlyLogQuery = {
  logql: string;
  namespace?: string;
  service?: string;
  hours?: number;
  limit?: number;
  keyword?: string;
  /** true 表示用户直接给了 LogQL */
  rawLogql: boolean;
};

const HELP_TEXT = [
  '用法：',
  '  查日志 namespace=hsy-inte1 error',
  '  查日志 namespace=hsy-inte1 service=c0518-saas-hsy-node Exception hours=2 limit=30',
  '  查日志 {k8s_namespace_name="hsy-inte1"} |= "timeout"',
  '',
  '说明：',
  '  - 关键字模式必须带 namespace 或 service（或配置 GRAFANA_LOG_DEFAULT_NAMESPACE），否则 Loki 扫描量过大易 400。',
  '  - 以 { 开头视为原始 LogQL。',
  '  - 可用参数：namespace|ns、service|svc、hours、limit。',
].join('\n');

function escapeLogqlDoubleQuoted(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

function escapeLogqlRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** 导出供单测：把友好查询编译为 LogQL */
export function buildLogqlFromFriendlyParts(parts: {
  namespace?: string;
  service?: string;
  keyword?: string;
  defaultNamespace?: string;
}): { logql: string; namespace?: string; service?: string; keyword?: string } | { error: string } {
  const namespace = (parts.namespace ?? '').trim() || (parts.defaultNamespace ?? '').trim() || undefined;
  const service = (parts.service ?? '').trim() || undefined;
  const keyword = (parts.keyword ?? '').trim() || undefined;

  if (!namespace && !service) {
    return {
      error:
        '关键字查询缺少范围：请指定 namespace=… 或 service=…，或在 .env 设置 GRAFANA_LOG_DEFAULT_NAMESPACE。',
    };
  }

  const selectors: string[] = [];
  if (namespace) selectors.push(`k8s_namespace_name="${escapeLogqlDoubleQuoted(namespace)}"`);
  if (service) {
    // 短名/片段友好：默认子串匹配（service=c0518 → service_name=~".*c0518.*"）
    selectors.push(`service_name=~".*${escapeLogqlRegex(service)}.*"`);
  }
  let logql = `{${selectors.join(',')}}`;
  if (keyword) {
    logql += ` |= "${escapeLogqlDoubleQuoted(keyword)}"`;
  }
  return { logql, namespace, service, keyword };
}

function parseMetaKvTokens(prefix: string): {
  hours?: number;
  limit?: number;
  namespace?: string;
  service?: string;
  rest: string;
} {
  const tokens = prefix.split(/\s+/).filter(Boolean);
  let namespace: string | undefined;
  let service: string | undefined;
  let hours: number | undefined;
  let limit: number | undefined;
  const restParts: string[] = [];

  for (const token of tokens) {
    const eq = token.indexOf('=');
    if (eq > 0) {
      const key = token.slice(0, eq).toLowerCase();
      const value = token.slice(eq + 1).trim();
      if (!value) continue;
      if (key === 'namespace' || key === 'ns') {
        namespace = value;
        continue;
      }
      if (key === 'service' || key === 'svc') {
        service = value;
        continue;
      }
      if (key === 'hours' || key === 'hour') {
        const n = Number(value);
        if (Number.isFinite(n) && n > 0) hours = n;
        continue;
      }
      if (key === 'limit') {
        const n = Number(value);
        if (Number.isFinite(n) && n > 0) limit = Math.floor(n);
        continue;
      }
    }
    restParts.push(token);
  }

  return { hours, limit, namespace, service, rest: restParts.join(' ').trim() };
}

/**
 * 解析「查日志」后的参数串。
 * 例：namespace=hsy-inte1 service=foo hours=2 limit=20 timeout error
 * 例：hours=1 limit=100 {k8s_namespace_name="hsy-test1"} | user_req_id="…"
 */
export function parseFriendlyLogQuery(
  raw: string,
  defaults?: { defaultNamespace?: string; defaultHours?: number; defaultLimit?: number }
): ParsedFriendlyLogQuery | { error: string; help: string } {
  const text = (raw ?? '').trim();
  if (!text) {
    return { error: '请提供查询内容。', help: HELP_TEXT };
  }

  const braceAt = text.indexOf('{');
  if (braceAt >= 0) {
    const prefix = text.slice(0, braceAt).trim();
    const logql = text.slice(braceAt).trim();
    const meta = parseMetaKvTokens(prefix);
    return {
      logql,
      rawLogql: true,
      hours: meta.hours ?? defaults?.defaultHours,
      limit: meta.limit ?? defaults?.defaultLimit,
    };
  }

  const meta = parseMetaKvTokens(text);
  const built = buildLogqlFromFriendlyParts({
    namespace: meta.namespace,
    service: meta.service,
    keyword: meta.rest || undefined,
    defaultNamespace: defaults?.defaultNamespace,
  });
  if ('error' in built) {
    return { error: built.error, help: HELP_TEXT };
  }

  return {
    logql: built.logql,
    namespace: built.namespace,
    service: built.service,
    keyword: built.keyword,
    hours: meta.hours ?? defaults?.defaultHours,
    limit: meta.limit ?? defaults?.defaultLimit,
    rawLogql: false,
  };
}

function resolveDatasourceUid(datasource?: string): { uid: string; name: string } {
  const override = (datasource ?? '').trim();
  if (override) {
    if (override === 'loki' || override === config.grafana.defaultDatasourceName) {
      return { uid: config.grafana.defaultDatasourceUid, name: config.grafana.defaultDatasourceName };
    }
    if (override === 'loki-tx-dev') {
      return { uid: config.grafana.txDevDatasourceUid, name: 'loki-tx-dev' };
    }
    // 当作 uid
    return { uid: override, name: override };
  }
  return {
    uid: config.grafana.defaultDatasourceUid,
    name: config.grafana.defaultDatasourceName,
  };
}

function toRfc3339HoursAgo(hours: number, now = new Date()): { start: string; end: string } {
  const end = now.toISOString();
  const startMs = now.getTime() - Math.max(0.1, hours) * 3600_000;
  return { start: new Date(startMs).toISOString(), end };
}

function resolveTimeRange(input: {
  hours?: number;
  startRfc3339?: string;
  endRfc3339?: string;
}): { start: string; end: string } {
  const startIn = (input.startRfc3339 ?? '').trim();
  const endIn = (input.endRfc3339 ?? '').trim();
  if (startIn && endIn && !Number.isNaN(Date.parse(startIn)) && !Number.isNaN(Date.parse(endIn))) {
    return { start: new Date(startIn).toISOString(), end: new Date(endIn).toISOString() };
  }
  const hours =
    input.hours != null && Number.isFinite(Number(input.hours)) && Number(input.hours) > 0
      ? Number(input.hours)
      : config.grafana.defaultHours;
  return toRfc3339HoursAgo(hours);
}

/** UI 快扫：user_req_id metadata 过滤（最快） */
export function buildUserReqIdScanLogql(namespace: string, userReqId: string): string {
  const ns = namespace.trim();
  const id = userReqId.trim();
  return `{k8s_namespace_name="${escapeLogqlDoubleQuoted(ns)}"} | user_req_id="${escapeLogqlDoubleQuoted(id)}"`;
}

/** UI 快扫：正文包含（可能是 userId） */
export function buildLineContainsScanLogql(namespace: string, text: string): string {
  const ns = namespace.trim();
  const t = text.trim();
  return `{k8s_namespace_name="${escapeLogqlDoubleQuoted(ns)}"} |= "${escapeLogqlDoubleQuoted(t)}"`;
}

/** UI 精读：双服务窄查询 */
export function buildCloseReadLogql(
  namespace: string,
  service: string,
  userReqId: string,
  lineRegex: string
): string {
  const ns = namespace.trim();
  const svc = service.trim();
  const id = userReqId.trim();
  const re = lineRegex.trim();
  return `{k8s_namespace_name="${escapeLogqlDoubleQuoted(ns)}", service_name="${escapeLogqlDoubleQuoted(svc)}"} | user_req_id="${escapeLogqlDoubleQuoted(id)}" |~ "${escapeLogqlDoubleQuoted(re)}"`;
}

export function getGrafanaLogsUiDefaults(): GrafanaLogsUiDefaults {
  return {
    defaultNamespace: config.grafana.defaultNamespace || 'hsy-inte1',
    defaultHours: config.grafana.defaultHours,
    defaultLimit: config.grafana.defaultLimit,
    defaultDatasourceName: config.grafana.defaultDatasourceName,
    defaultDatasourceUid: config.grafana.defaultDatasourceUid,
    closeReadWindowSeconds: 30,
    serviceADefault: 'c0247-saas-platform',
    serviceARegexDefault: 'http request|http response',
    serviceBDefault: 'c6583-paas-generic-kit',
    serviceBRegexDefault: 'gql executed|count query|dao rewrite sql|error|fail',
  };
}

export async function listGrafanaLabelValues(input: {
  labelName: string;
  datasource?: string;
  hours?: number;
}): Promise<{ success: boolean; values: string[]; error?: string; datasourceUid?: string }> {
  const ds = resolveDatasourceUid(input.datasource);
  const labelName = (input.labelName ?? '').trim();
  if (!labelName) {
    return { success: false, values: [], error: 'labelName 不能为空', datasourceUid: ds.uid };
  }
  const { start, end } = toRfc3339HoursAgo(input.hours ?? 24);
  try {
    const client = createClient();
    const result = await client.callTool('list_loki_label_values', {
      datasourceUid: ds.uid,
      labelName,
      startRfc3339: start,
      endRfc3339: end,
    });
    if (result.isError) {
      return { success: false, values: [], error: result.text || '列出 label 失败', datasourceUid: ds.uid };
    }
    let values: string[] = [];
    if (Array.isArray(result.parsedJson)) {
      values = result.parsedJson.map((v) => String(v)).filter(Boolean);
    } else if (result.parsedJson && typeof result.parsedJson === 'object') {
      const arr = (result.parsedJson as { data?: unknown }).data;
      if (Array.isArray(arr)) values = arr.map((v) => String(v)).filter(Boolean);
    }
    values.sort((a, b) => a.localeCompare(b));
    return { success: true, values, datasourceUid: ds.uid };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return { success: false, values: [], error: msg, datasourceUid: ds.uid };
  }
}

/** 直接按 LogQL + 时间窗查询（页签主路径） */
export async function queryGrafanaLogql(input: {
  logql: string;
  hours?: number;
  startRfc3339?: string;
  endRfc3339?: string;
  limit?: number;
  datasource?: string;
}): Promise<GrafanaLogQueryResult> {
  const ds = resolveDatasourceUid(input.datasource);
  const logql = (input.logql ?? '').trim();
  if (!logql) {
    return {
      success: false,
      error: 'LogQL 不能为空',
      help: HELP_TEXT,
      lines: [],
      datasourceUid: ds.uid,
      datasourceName: ds.name,
    };
  }
  const limitRaw =
    input.limit != null && Number.isFinite(Number(input.limit)) && Number(input.limit) > 0
      ? Math.floor(Number(input.limit))
      : config.grafana.defaultLimit;
  const limit = Math.min(200, Math.max(1, limitRaw));
  const { start, end } = resolveTimeRange(input);

  try {
    const client = createClient();
    const result = await client.callTool('query_loki_logs', {
      datasourceUid: ds.uid,
      logql,
      limit,
      startRfc3339: start,
      endRfc3339: end,
      direction: 'backward',
    });

    if (result.isError) {
      return {
        success: false,
        error: result.text || 'Grafana Loki 查询失败',
        logql,
        datasourceUid: ds.uid,
        datasourceName: ds.name,
        start,
        end,
        limit,
        lines: [],
      };
    }

    if (typeof result.text === 'string' && /status code 400|query would read too many bytes/i.test(result.text)) {
      return {
        success: false,
        error: result.text,
        help: HELP_TEXT,
        logql,
        datasourceUid: ds.uid,
        datasourceName: ds.name,
        start,
        end,
        limit,
        lines: [],
      };
    }

    const payload = result.parsedJson;
    const lines = normalizeLogLines(payload);
    const hints =
      payload && typeof payload === 'object' ? (payload as { hints?: unknown }).hints : undefined;
    return {
      success: true,
      logql,
      datasourceUid: ds.uid,
      datasourceName: ds.name,
      start,
      end,
      limit,
      total: lines.length,
      lines,
      hints,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return {
      success: false,
      error: msg,
      help: HELP_TEXT,
      logql,
      datasourceUid: ds.uid,
      datasourceName: ds.name,
      start,
      end,
      limit,
      lines: [],
    };
  }
}

function normalizeLogLines(payload: unknown): GrafanaLogLine[] {
  if (!payload || typeof payload !== 'object') return [];
  const data = (payload as { data?: unknown }).data;
  if (!Array.isArray(data)) return [];
  const lines: GrafanaLogLine[] = [];
  for (const row of data) {
    if (!row || typeof row !== 'object') continue;
    const item = row as {
      timestamp?: unknown;
      line?: unknown;
      labels?: Record<string, string>;
      structuredMetadata?: Record<string, string>;
    };
    const line = typeof item.line === 'string' ? item.line : '';
    if (!line) continue;
    const labels = item.labels ?? {};
    const meta = item.structuredMetadata ?? {};
    const ts = typeof item.timestamp === 'string' ? item.timestamp : undefined;
    let timeText: string | undefined;
    if (ts && /^\d+$/.test(ts)) {
      // Loki 纳秒时间戳
      const ms = Number(BigInt(ts) / 1_000_000n);
      if (Number.isFinite(ms)) timeText = new Date(ms).toISOString();
    }
    lines.push({
      timestamp: ts,
      timeText,
      line,
      service: labels.service_name,
      namespace: labels.k8s_namespace_name ?? labels.service_namespace,
      pod: labels.k8s_pod_name,
      level: meta.level ?? meta.detected_level,
    });
  }
  return lines;
}

function createClient(): GrafanaMcpClient {
  return new GrafanaMcpClient({
    url: config.grafana.mcpUrl,
    token: config.grafana.mcpToken,
    timeoutMs: config.grafana.timeoutMs,
  });
}

export async function queryGrafanaLogs(input: GrafanaLogQueryInput = {}): Promise<GrafanaLogQueryResult> {
  const directLogql = (input.logql ?? '').trim();
  if (directLogql) {
    return queryGrafanaLogql({
      logql: directLogql,
      hours: input.hours,
      startRfc3339: input.startRfc3339,
      endRfc3339: input.endRfc3339,
      limit: input.limit,
      datasource: input.datasource,
    });
  }

  const ds = resolveDatasourceUid(input.datasource);
  const hours =
    input.hours != null && Number.isFinite(Number(input.hours)) && Number(input.hours) > 0
      ? Number(input.hours)
      : config.grafana.defaultHours;
  const limitRaw =
    input.limit != null && Number.isFinite(Number(input.limit)) && Number(input.limit) > 0
      ? Math.floor(Number(input.limit))
      : config.grafana.defaultLimit;
  const limit = Math.min(200, Math.max(1, limitRaw));

  const queryText = (input.query ?? '').trim();
  const composedParts: string[] = [];
  if (input.namespace?.trim()) composedParts.push(`namespace=${input.namespace.trim()}`);
  if (input.service?.trim()) composedParts.push(`service=${input.service.trim()}`);
  if (queryText) composedParts.push(queryText);
  const composed = composedParts.join(' ').trim();

  if (!composed) {
    return {
      success: false,
      error: '请提供查询内容。',
      help: HELP_TEXT,
      lines: [],
      datasourceUid: ds.uid,
      datasourceName: ds.name,
    };
  }

  const parsed = parseFriendlyLogQuery(composed, {
    defaultNamespace: config.grafana.defaultNamespace,
    defaultHours: hours,
    defaultLimit: limit,
  });
  if ('error' in parsed) {
    return {
      success: false,
      error: parsed.error,
      help: parsed.help,
      lines: [],
      datasourceUid: ds.uid,
      datasourceName: ds.name,
    };
  }

  return queryGrafanaLogql({
    logql: parsed.logql,
    hours: parsed.hours ?? hours,
    startRfc3339: input.startRfc3339,
    endRfc3339: input.endRfc3339,
    limit: parsed.limit ?? limit,
    datasource: input.datasource,
  });
}
