/* AI 生成 By Peng.Guo */
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
} from 'react';
import { extractGqlIo } from './domain/grafanaLogs/extractGqlIo';
import type { AppThemeTokens } from './domain/theme/appTheme';
import { Button } from './view/Button';
import { GqlCodePanel } from './view/GqlCodePanel';

type LogLine = {
  timestamp?: string;
  timeText?: string;
  line?: string;
  service?: string;
  namespace?: string;
  level?: string;
};

type QueryResult = {
  success?: boolean;
  error?: string;
  logql?: string;
  start?: string;
  end?: string;
  total?: number;
  lines?: LogLine[];
};

type GrafanaLogsPanelProps = {
  apiBase: string;
  addLog: (line: string) => void;
  themeTokens: AppThemeTokens;
};

type Prefs = {
  namespace: string;
  hours: number;
  limit: number;
};

const PREFS_KEY = 'adc-grafana-logs-prefs-v1';

function countHeaderKeys(headersText: string): number {
  if (!headersText.trim()) return 0;
  try {
    const obj = JSON.parse(headersText) as unknown;
    if (obj && typeof obj === 'object' && !Array.isArray(obj)) {
      return Object.keys(obj as Record<string, unknown>).length;
    }
  } catch {
    // ignore
  }
  return 0;
}

const HOUR_OPTIONS = [
  { value: 0.25, label: '15 分钟' },
  { value: 1, label: '1 小时' },
  { value: 3, label: '3 小时' },
  { value: 24, label: '24 小时' },
];

/** 优先 Filter 的 request/response；并兜底 gql executed / data JSON */
const GQL_LINE_REGEX =
  'SecurityAndLoggingFilter - http (request|response)|gql executed|"data"|"errors"';

/** Filter 截断时二次拓宽：同 user_req_id 下尽量多捞含 JSON 的行 */
const GQL_FALLBACK_REGEX = 'graphql|gql executed|"data"|"errors"|http response|http request';

function escapeLogqlDoubleQuoted(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

function buildGqlFocusLogql(namespace: string, userReqId: string, lineRegex = GQL_LINE_REGEX): string {
  return `{k8s_namespace_name="${escapeLogqlDoubleQuoted(namespace.trim())}"} | user_req_id="${escapeLogqlDoubleQuoted(userReqId.trim())}" |~ "${escapeLogqlDoubleQuoted(lineRegex)}"`;
}

function loadPrefs(): Prefs | null {
  try {
    const raw = window.localStorage.getItem(PREFS_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<Prefs>;
    const namespace = typeof parsed.namespace === 'string' ? parsed.namespace.trim() : '';
    const hours = Number(parsed.hours);
    const limit = Number(parsed.limit);
    if (!namespace && !Number.isFinite(hours) && !Number.isFinite(limit)) return null;
    return {
      namespace: namespace || 'hsy-inte1',
      hours: Number.isFinite(hours) && hours > 0 ? hours : 1,
      limit: Number.isFinite(limit) ? Math.min(200, Math.max(1, Math.round(limit))) : 50,
    };
  } catch {
    return null;
  }
}

function savePrefs(prefs: Prefs): void {
  try {
    window.localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // ignore quota / private mode
  }
}

function fieldStyle(themeTokens: AppThemeTokens): CSSProperties {
  return {
    height: 28,
    borderRadius: 6,
    border: `1px solid ${themeTokens.inputBorder}`,
    background: themeTokens.inputBackground,
    color: themeTokens.textPrimary,
    padding: '0 8px',
    fontSize: 12,
    boxSizing: 'border-box',
  };
}

function panelStyle(themeTokens: AppThemeTokens): CSSProperties {
  return {
    border: `1px solid ${themeTokens.inputBorder}`,
    borderRadius: 10,
    background: themeTokens.workspacePanelSubtleBackground,
    padding: 12,
    marginBottom: 12,
  };
}

export function GrafanaLogsPanel({ apiBase, addLog, themeTokens }: GrafanaLogsPanelProps) {
  const initialPrefs = useMemo(() => loadPrefs(), []);
  const [namespaces, setNamespaces] = useState<string[]>([]);
  const [namespace, setNamespace] = useState(initialPrefs?.namespace || 'hsy-inte1');
  const [hours, setHours] = useState(initialPrefs?.hours ?? 1);
  const [limit, setLimit] = useState(initialPrefs?.limit ?? 50);
  const [reqId, setReqId] = useState('');
  const [envOpen, setEnvOpen] = useState(false);
  const [envFilter, setEnvFilter] = useState('');
  const [envHighlight, setEnvHighlight] = useState(0);
  const envWrapRef = useRef<HTMLDivElement | null>(null);
  const envSearchRef = useRef<HTMLInputElement | null>(null);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [operation, setOperation] = useState('');
  const [gqlIn, setGqlIn] = useState('');
  const [requestHeaders, setRequestHeaders] = useState('');
  const [gqlOut, setGqlOut] = useState('');
  const [outputTruncated, setOutputTruncated] = useState(false);
  const [rawLines, setRawLines] = useState<LogLine[]>([]);
  const [showHeaders, setShowHeaders] = useState(false);
  const [showOut, setShowOut] = useState(false);
  const [showRaw, setShowRaw] = useState(false);

  useEffect(() => {
    savePrefs({ namespace, hours, limit });
  }, [namespace, hours, limit]);

  useEffect(() => {
    const onDocMouseDown = (ev: MouseEvent) => {
      if (!envWrapRef.current?.contains(ev.target as Node)) {
        setEnvOpen(false);
        setEnvFilter('');
        setEnvHighlight(0);
      }
    };
    document.addEventListener('mousedown', onDocMouseDown);
    return () => document.removeEventListener('mousedown', onDocMouseDown);
  }, []);

  useEffect(() => {
    if (!envOpen) return;
    setEnvFilter('');
    setEnvHighlight(0);
    const t = window.setTimeout(() => envSearchRef.current?.focus(), 0);
    return () => window.clearTimeout(t);
  }, [envOpen]);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const [defRes, nsRes] = await Promise.all([
          fetch(`${apiBase}/grafana-logs/defaults`),
          fetch(`${apiBase}/grafana-logs/labels/k8s_namespace_name?hours=24`),
        ]);
        const defJson = (await defRes.json()) as {
          defaultNamespace?: string;
          defaultHours?: number;
          defaultLimit?: number;
        };
        const nsJson = (await nsRes.json()) as { success?: boolean; values?: string[]; error?: string };
        if (cancelled) return;

        // 有本地记忆时不覆盖；仅在无记忆时用服务端默认值
        const prefs = loadPrefs();
        if (!prefs) {
          if (defJson.defaultNamespace) setNamespace(defJson.defaultNamespace);
          if (defJson.defaultHours) setHours(Number(defJson.defaultHours) || 1);
          if (defJson.defaultLimit) setLimit(Number(defJson.defaultLimit) || 50);
        }

        if (nsJson.success && Array.isArray(nsJson.values) && nsJson.values.length) {
          setNamespaces(nsJson.values);
        } else if (nsJson.error) {
          addLog(`查日志：加载 namespace 失败 ${nsJson.error}`);
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        addLog(`查日志：加载默认配置失败 ${msg}`);
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [apiBase, addLog]);

  const filteredNamespaces = useMemo(() => {
    const q = envFilter.trim().toLowerCase();
    const source = namespaces.length ? namespaces : [namespace || 'hsy-inte1'];
    if (!q) return source;
    return source.filter((ns) => ns.toLowerCase().includes(q));
  }, [envFilter, namespace, namespaces]);

  const pickNamespace = (ns: string) => {
    setNamespace(ns);
    setEnvOpen(false);
    setEnvFilter('');
    setEnvHighlight(0);
  };

  const openEnvDropdown = () => {
    setEnvOpen((v) => !v);
  };

  const onEnvSearchKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setEnvHighlight((i) => Math.min(i + 1, Math.max(0, filteredNamespaces.length - 1)));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setEnvHighlight((i) => Math.max(0, i - 1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const next = filteredNamespaces[envHighlight] || filteredNamespaces[0];
      if (next) pickNamespace(next);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      setEnvOpen(false);
      setEnvFilter('');
      setEnvHighlight(0);
    }
  };

  const runQuery = useCallback(
    async (payload: { logql: string; hours: number; limit: number }): Promise<QueryResult> => {
      const res = await fetch(`${apiBase}/grafana-logs/query`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      return (await res.json()) as QueryResult;
    },
    [apiBase]
  );

  const onQuery = async () => {
    if (!namespace.trim()) {
      setError('请选择环境');
      return;
    }
    if (!reqId.trim()) {
      setError('请填写 user_req_id');
      return;
    }

    const nextLogql = buildGqlFocusLogql(namespace, reqId);
    setLoading(true);
    setError('');
    setOperation('');
    setGqlIn('');
    setRequestHeaders('');
    setGqlOut('');
    setOutputTruncated(false);
    setRawLines([]);
    setShowHeaders(false);
    setShowOut(false);
    setShowRaw(false);

    try {
      addLog(`查日志 LogQL: ${nextLogql}`);
      const queryLimit = Math.min(200, Math.max(1, limit));
      const result = await runQuery({
        logql: nextLogql,
        hours,
        limit: queryLimit,
      });
      let lines = Array.isArray(result.lines) ? result.lines : [];

      if (!result.success) {
        const msg = result.error || '查询失败';
        addLog(`查日志失败: ${msg}`);
        setError(msg);
        return;
      }
      if (!lines.length) {
        const msg = '未命中相关日志。可加大时间窗，或确认 namespace / user_req_id。';
        addLog(`查日志: ${msg}`);
        setError(msg);
        return;
      }

      let extracted = extractGqlIo(lines);

      // Filter body 截断且无实质出参时，二次拓宽捞更多行
      const needFallback =
        !!extracted.outputTruncated &&
        (!extracted.output || /"truncated"\s*:\s*true/.test(extracted.output));
      if (needFallback) {
        const fallbackLogql = buildGqlFocusLogql(namespace, reqId, GQL_FALLBACK_REGEX);
        addLog(`查日志兜底 LogQL: ${fallbackLogql}`);
        const fallback = await runQuery({
          logql: fallbackLogql,
          hours,
          limit: queryLimit,
        });
        if (fallback.success && Array.isArray(fallback.lines) && fallback.lines.length) {
          const merged = [...lines, ...fallback.lines];
          const seen = new Set<string>();
          lines = merged.filter((row) => {
            const key = `${row.timestamp || ''}|${row.line || ''}`;
            if (seen.has(key)) return false;
            seen.add(key);
            return true;
          });
          extracted = extractGqlIo(lines);
        }
      }

      setRawLines(lines);
      setOperation(extracted.operation);
      setGqlIn(extracted.input);
      setRequestHeaders(extracted.requestHeaders || '');
      setGqlOut(extracted.output);
      setOutputTruncated(!!extracted.outputTruncated);

      if (!extracted.input && !extracted.output) {
        addLog('查日志: 命中行未能解析出入参/出参，可展开原始日志。');
        setShowRaw(true);
      } else if (extracted.outputTruncated) {
        const note =
          extracted.responseMeta?.bodyNote ||
          '出参在平台日志里可能被截断，已尽量保留能拿到的内容';
        addLog(`查日志: 入参已解析；${note}`);
      } else {
        addLog(
          `查日志完成: 命中 ${lines.length} 行` +
            (extracted.operation ? `，operation=${extracted.operation}` : '')
        );
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      addLog(`查日志异常: ${msg}`);
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  const copyText = async (text: string, tip: string) => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      addLog(tip);
    } catch {
      addLog('复制失败');
    }
  };

  const fs = fieldStyle(themeTokens);

  return (
    <section
      style={{
        flex: 1,
        minHeight: 0,
        overflow: 'auto',
        padding: '10px 12px',
        color: themeTokens.textPrimary,
      }}
    >
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          gap: 6,
          alignItems: 'center',
          marginBottom: 10,
          padding: '6px 8px',
          borderRadius: 8,
          border: `1px solid ${themeTokens.inputBorder}`,
          background: themeTokens.workspacePanelSubtleBackground,
        }}
      >
        <div ref={envWrapRef} style={{ position: 'relative', width: 168 }}>
          <button
            type="button"
            onClick={openEnvDropdown}
            title="环境"
            aria-label="环境"
            aria-haspopup="listbox"
            aria-expanded={envOpen}
            style={{
              ...fs,
              width: '100%',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 6,
              cursor: 'pointer',
              textAlign: 'left',
              paddingRight: 6,
            }}
          >
            <span
              style={{
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
                flex: 1,
              }}
            >
              {namespace || '选择环境'}
            </span>
            <span
              aria-hidden
              style={{
                fontSize: 10,
                color: themeTokens.textSecondary,
                transform: envOpen ? 'rotate(180deg)' : 'none',
                transition: 'transform 0.12s ease',
                flexShrink: 0,
              }}
            >
              ▼
            </span>
          </button>
          {envOpen ? (
            <div
              style={{
                position: 'absolute',
                top: '100%',
                left: 0,
                width: 220,
                zIndex: 20,
                marginTop: 2,
                borderRadius: 6,
                border: `1px solid ${themeTokens.inputBorder}`,
                background: themeTokens.inputBackground,
                boxShadow: '0 8px 20px rgba(0,0,0,0.35)',
                overflow: 'hidden',
              }}
            >
              <div style={{ padding: 6, borderBottom: `1px solid ${themeTokens.inputBorder}` }}>
                <input
                  ref={envSearchRef}
                  value={envFilter}
                  onChange={(e) => {
                    setEnvFilter(e.target.value);
                    setEnvHighlight(0);
                  }}
                  onKeyDown={onEnvSearchKeyDown}
                  placeholder="搜索环境…"
                  style={{ ...fs, width: '100%' }}
                  aria-label="搜索环境"
                  autoComplete="off"
                />
              </div>
              <div role="listbox" style={{ maxHeight: 200, overflow: 'auto' }}>
                {filteredNamespaces.length ? (
                  filteredNamespaces.map((ns, idx) => {
                    const active = ns === namespace;
                    const highlighted = idx === envHighlight;
                    return (
                      <button
                        key={ns}
                        type="button"
                        role="option"
                        aria-selected={active}
                        onMouseEnter={() => setEnvHighlight(idx)}
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => pickNamespace(ns)}
                        style={{
                          display: 'block',
                          width: '100%',
                          textAlign: 'left',
                          border: 'none',
                          background: highlighted
                            ? `${themeTokens.tabActiveBorder}28`
                            : active
                              ? `${themeTokens.tabActiveBorder}14`
                              : 'transparent',
                          color: themeTokens.textPrimary,
                          padding: '6px 8px',
                          fontSize: 12,
                          cursor: 'pointer',
                        }}
                      >
                        {ns}
                      </button>
                    );
                  })
                ) : (
                  <div style={{ padding: '8px', fontSize: 12, color: themeTokens.textSecondary }}>无匹配环境</div>
                )}
              </div>
            </div>
          ) : null}
        </div>

        <select
          value={String(hours)}
          onChange={(e) => setHours(Number(e.target.value))}
          title="时间"
          aria-label="时间"
          style={{ ...fs, width: 96 }}
        >
          {HOUR_OPTIONS.map((opt) => (
            <option key={opt.value} value={String(opt.value)}>
              {opt.label}
            </option>
          ))}
        </select>

        <input
          type="number"
          min={1}
          max={200}
          value={limit}
          onChange={(e) => setLimit(Math.min(200, Math.max(1, Number(e.target.value) || 50)))}
          title="条数"
          aria-label="条数"
          style={{ ...fs, width: 56 }}
        />

        <input
          value={reqId}
          onChange={(e) => setReqId(e.target.value)}
          placeholder="user_req_id"
          style={{ ...fs, flex: 1, minWidth: 180 }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') void onQuery();
          }}
        />

        <Button themeTokens={themeTokens} size="sm" loading={loading} onClick={() => void onQuery()}>
          查询
        </Button>
      </div>

      {error ? (
        <div style={{ marginBottom: 10, fontSize: 12, color: themeTokens.statusError, whiteSpace: 'pre-wrap' }}>
          {error}
        </div>
      ) : null}

      <div style={panelStyle(themeTokens)}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
              <span style={{ fontSize: 12, color: themeTokens.textSecondary }}>
                入参
                {operation ? (
                  <span style={{ marginLeft: 8 }}>{operation}</span>
                ) : null}
              </span>
              <div style={{ display: 'flex', gap: 4 }}>
                <Button
                  themeTokens={themeTokens}
                  size="sm"
                  variant="ghost"
                  disabled={!gqlIn}
                  onClick={() => void copyText(gqlIn, '已复制入参')}
                >
                  复制
                </Button>
                <Button
                  themeTokens={themeTokens}
                  size="sm"
                  variant="ghost"
                  disabled={!gqlIn && !gqlOut}
                  onClick={() =>
                    void copyText(
                      JSON.stringify({ operation, variables: gqlIn, data: gqlOut }, null, 2),
                      '已复制 GQL 对照'
                    )
                  }
                >
                  复制全部
                </Button>
              </div>
            </div>
            <GqlCodePanel code={gqlIn} minHeight={480} maxHeight={720} />
          </div>
          <div>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: showHeaders ? 4 : 0,
              }}
            >
              <span style={{ fontSize: 12, color: themeTokens.textSecondary }}>
                Headers
                {requestHeaders ? (
                  <span style={{ marginLeft: 8 }}>{countHeaderKeys(requestHeaders)} 项</span>
                ) : null}
              </span>
              <div style={{ display: 'flex', gap: 4 }}>
                <Button
                  themeTokens={themeTokens}
                  size="sm"
                  variant="ghost"
                  disabled={!requestHeaders}
                  onClick={() => void copyText(requestHeaders, '已复制 Headers')}
                >
                  复制
                </Button>
                <Button
                  themeTokens={themeTokens}
                  size="sm"
                  variant="ghost"
                  disabled={!requestHeaders}
                  onClick={() => setShowHeaders((v) => !v)}
                >
                  {showHeaders ? '收起' : '展开'}
                </Button>
              </div>
            </div>
            {showHeaders ? (
              <pre
                style={{
                  margin: 0,
                  minHeight: 80,
                  maxHeight: 280,
                  overflow: 'auto',
                  padding: 10,
                  borderRadius: 8,
                  border: `1px solid ${themeTokens.inputBorder}`,
                  background: themeTokens.inputBackground,
                  fontSize: 12,
                  whiteSpace: 'pre-wrap',
                  fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
                }}
              >
                {requestHeaders || '—'}
              </pre>
            ) : null}
          </div>
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: showOut ? 4 : 0 }}>
              <span style={{ fontSize: 12, color: themeTokens.textSecondary }}>
                出参
                {gqlOut ? (
                  <span style={{ marginLeft: 8 }}>{gqlOut.length.toLocaleString()} 字符</span>
                ) : null}
                {outputTruncated ? (
                  <span style={{ marginLeft: 8, color: themeTokens.statusWarning }}>（截断）</span>
                ) : null}
              </span>
              <div style={{ display: 'flex', gap: 4 }}>
                <Button
                  themeTokens={themeTokens}
                  size="sm"
                  variant="ghost"
                  disabled={!gqlOut}
                  onClick={() => void copyText(gqlOut, '已复制出参')}
                >
                  复制
                </Button>
                <Button themeTokens={themeTokens} size="sm" variant="ghost" onClick={() => setShowOut((v) => !v)}>
                  {showOut ? '收起' : '展开'}
                </Button>
              </div>
            </div>
            {showOut ? (
              <pre
                style={{
                  margin: 0,
                  minHeight: 120,
                  maxHeight: 320,
                  overflow: 'auto',
                  padding: 10,
                  borderRadius: 8,
                  border: `1px solid ${
                    outputTruncated ? themeTokens.statusWarning : themeTokens.inputBorder
                  }`,
                  background: themeTokens.inputBackground,
                  fontSize: 12,
                  whiteSpace: 'pre-wrap',
                  fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
                }}
              >
                {gqlOut || '—'}
              </pre>
            ) : null}
          </div>
        </div>
      </div>

      <div style={panelStyle(themeTokens)}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div style={{ fontSize: 12, color: themeTokens.textSecondary }}>
            原始命中 {rawLines.length} 条（一般不用看）
          </div>
          <Button themeTokens={themeTokens} size="sm" variant="ghost" onClick={() => setShowRaw((v) => !v)}>
            {showRaw ? '收起' : '展开'}
          </Button>
        </div>
        {showRaw ? (
          <div style={{ maxHeight: 240, overflow: 'auto', marginTop: 8 }}>
            {rawLines.map((row, idx) => (
              <div
                key={`${row.timestamp}-${idx}`}
                style={{
                  fontSize: 11,
                  padding: '6px 0',
                  borderBottom: `1px solid ${themeTokens.inputBorder}`,
                  fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
                  wordBreak: 'break-word',
                  color: themeTokens.textSecondary,
                }}
              >
                <span style={{ marginRight: 8 }}>{row.timeText || '—'}</span>
                <span style={{ marginRight: 8 }}>{row.service || ''}</span>
                {row.line}
              </div>
            ))}
          </div>
        ) : null}
      </div>
    </section>
  );
}
